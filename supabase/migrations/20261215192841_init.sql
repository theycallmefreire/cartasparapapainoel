-- =====================================================================
-- cartasparapapainoel.com.br — migration inicial
--
-- Ideia central: o navegador NUNCA lê nem escreve nas tabelas direto.
-- RLS fica ligado em todas as tabelas, sem nenhuma política, então as
-- chaves públicas (anon/authenticated) não acessam nada. Todo acesso
-- passa pelo Cloudflare Worker, que usa a chave service_role e chama
-- as funções abaixo. As regras (limites, encerramento, filtro) moram
-- dentro dessas funções, então ninguém pula elas.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Configuração (uma linha só). Ajustável sem novo deploy:
--    update public.config set max_letters_per_day = 5;
-- ---------------------------------------------------------------------
create table public.config (
  id                        boolean primary key default true check (id),
  closes_at                 timestamptz not null default '2026-12-24 23:59:59-03',
  christmas_at              timestamptz not null default '2026-12-25 00:00:00-03',
  letter_cooldown_seconds   int not null default 60,
  max_letters_per_day       int not null default 3,
  max_letters_per_season    int not null default 10,
  max_votes_per_day         int not null default 100,
  max_pix_lookups_per_hour  int not null default 30,
  auto_hide_reports         int not null default 3   -- 0 desliga a ocultação automática
);
insert into public.config default values;

-- ---------------------------------------------------------------------
-- 2. Tabelas
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nickname    text not null check (nickname ~ '^[A-Za-z0-9_-]{3,24}$'),
  can_post    boolean not null default true,   -- false depois de golpe confirmado
  is_admin    boolean not null default false,
  created_at  timestamptz not null default now()
);
create unique index profiles_nickname_unique on public.profiles (lower(nickname));

create table public.letters (
  id            uuid primary key default gen_random_uuid(),
  author_id     uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 500 and body = btrim(body)),
  continent     text not null check (continent in ('AF','AN','AS','EU','NA','OC','SA')),
  country       text not null check (country ~ '^[A-Z]{2}$'),
  region        text check (region is null or char_length(region) between 1 and 80), -- estado: depois do lançamento
  city          text check (city is null or char_length(city) between 1 and 80),
  status        text not null default 'published' check (status in ('published','hidden','removed')),
  nice_count    int not null default 0,
  report_count  int not null default 0,
  created_at    timestamptz not null default now()
);
create index letters_wall_idx      on public.letters (status, created_at desc, id desc);
create index letters_country_idx   on public.letters (country, city, created_at desc);
create index letters_continent_idx on public.letters (continent, created_at desc);
create index letters_author_idx    on public.letters (author_id, created_at desc);

-- Chave Pix fica separada da carta: nunca sai junto na listagem.
create table public.letter_pix (
  letter_id  uuid primary key references public.letters(id) on delete cascade,
  -- só chave aleatória (formato UUID); CPF, celular e e-mail são recusados
  pix_key    text not null check (pix_key ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$')
);

create table public.votes (
  letter_id   uuid not null references public.letters(id) on delete cascade,
  voter_id    uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (letter_id, voter_id)
);
create index votes_voter_idx on public.votes (voter_id, created_at desc);

create table public.reports (
  letter_id    uuid not null references public.letters(id) on delete cascade,
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reason       text not null default 'golpe' check (reason in ('golpe','ofensivo','dados_pessoais','outro')),
  status       text not null default 'open' check (status in ('open','archived','confirmed')),
  created_at   timestamptz not null default now(),
  primary key (letter_id, reporter_id)
);

-- Registro de consultas de Pix, só para o limite por hora.
create table public.pix_lookups (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  letter_id   uuid not null references public.letters(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index pix_lookups_user_idx on public.pix_lookups (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- 3. Bloqueio de acesso direto
-- ---------------------------------------------------------------------
alter table public.config      enable row level security;
alter table public.profiles    enable row level security;
alter table public.letters     enable row level security;
alter table public.letter_pix  enable row level security;
alter table public.votes       enable row level security;
alter table public.reports     enable row level security;
alter table public.pix_lookups enable row level security;
-- Sem "create policy": anon e authenticated não leem nem escrevem nada.
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
-- O Worker (service_role) é o único que acessa. O Supabase já dá isso
-- por padrão; fica explícito para não depender do padrão.
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- ---------------------------------------------------------------------
-- 4. Funções auxiliares
-- ---------------------------------------------------------------------
create function public._is_closed() returns boolean
language sql stable as $$
  select now() > closes_at from public.config
$$;

-- true se o texto tiver link, e-mail ou telefone
create function public._has_contact_info(t text) returns boolean
language sql immutable as $$
  select t ~* '(https?://|www\.)'
      or t ~* '[a-z0-9-]+\.(com|net|org|br|io|me|ly|xyz|link|app|site|shop|info|online)(\M|/)'
      or t ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
      or t ~  '(\d[ ().-]*){8,}'
$$;

-- ---------------------------------------------------------------------
-- 5. Funções chamadas pelo Worker
--    Erros saem como texto curto (ex.: 'CLOSED') para o Worker traduzir.
-- ---------------------------------------------------------------------

-- Cria ou troca o apelido do usuário logado
create function public.set_nickname(p_user uuid, p_nickname text)
returns void language plpgsql as $$
begin
  insert into public.profiles (id, nickname) values (p_user, btrim(p_nickname))
  on conflict (id) do update set nickname = excluded.nickname;
exception
  when unique_violation then raise exception 'NICKNAME_TAKEN';
  when check_violation  then raise exception 'NICKNAME_INVALID';
end $$;

-- Escreve uma carta. Retorna o id da carta.
create function public.create_letter(
  p_author uuid, p_body text, p_continent text, p_country text,
  p_city text default null, p_pix_key text default null
) returns uuid language plpgsql as $$
declare
  cfg      public.config;
  v_body   text := btrim(coalesce(p_body, ''));
  v_city   text := nullif(btrim(coalesce(p_city, '')), '');
  v_pix    text := nullif(lower(btrim(coalesce(p_pix_key, ''))), '');
  v_id     uuid;
begin
  select * into cfg from public.config;
  if now() > cfg.closes_at then raise exception 'CLOSED'; end if;

  -- um envio por vez por usuário (evita burlar o limite com cliques simultâneos)
  perform pg_advisory_xact_lock(hashtext(p_author::text));

  if not exists (select 1 from public.profiles where id = p_author) then
    raise exception 'NO_PROFILE';
  end if;
  if not (select can_post from public.profiles where id = p_author) then
    raise exception 'BLOCKED';
  end if;

  if char_length(v_body) not between 1 and 500 then raise exception 'BODY_LENGTH'; end if;
  if public._has_contact_info(v_body) then raise exception 'CONTACT_INFO'; end if;

  if exists (select 1 from public.letters
             where author_id = p_author
               and created_at > now() - make_interval(secs => cfg.letter_cooldown_seconds)) then
    raise exception 'COOLDOWN';
  end if;
  if (select count(*) from public.letters
      where author_id = p_author and created_at > now() - interval '24 hours') >= cfg.max_letters_per_day then
    raise exception 'DAILY_LIMIT';
  end if;
  if (select count(*) from public.letters where author_id = p_author) >= cfg.max_letters_per_season then
    raise exception 'SEASON_LIMIT';
  end if;

  insert into public.letters (author_id, body, continent, country, city)
  values (p_author, v_body, upper(p_continent), upper(p_country), v_city)
  returning id into v_id;

  if v_pix is not null then
    begin
      insert into public.letter_pix (letter_id, pix_key) values (v_id, v_pix);
    exception when check_violation then
      raise exception 'PIX_NOT_RANDOM_KEY';
    end;
  end if;

  return v_id;
end $$;

-- Marca "bonzinho". Retorna o novo total da carta.
create function public.vote_nice(p_letter uuid, p_voter uuid)
returns int language plpgsql as $$
declare
  cfg      public.config;
  v_author uuid;
  v_count  int;
begin
  select * into cfg from public.config;
  if now() > cfg.closes_at then raise exception 'CLOSED'; end if;

  select author_id into v_author from public.letters where id = p_letter and status = 'published';
  if v_author is null then raise exception 'NOT_FOUND'; end if;
  if v_author = p_voter then raise exception 'OWN_LETTER'; end if;

  perform pg_advisory_xact_lock(hashtext('vote' || p_voter::text));
  if (select count(*) from public.votes
      where voter_id = p_voter and created_at > now() - interval '24 hours') >= cfg.max_votes_per_day then
    raise exception 'DAILY_LIMIT';
  end if;

  insert into public.votes (letter_id, voter_id) values (p_letter, p_voter)
  on conflict do nothing;
  if found then
    update public.letters set nice_count = nice_count + 1 where id = p_letter
    returning nice_count into v_count;
  else
    select nice_count into v_count from public.letters where id = p_letter;
  end if;
  return v_count;
end $$;

-- Devolve a chave Pix de uma carta (só para usuário logado). Continua
-- funcionando depois do encerramento.
create function public.get_pix(p_letter uuid, p_user uuid)
returns text language plpgsql as $$
declare
  cfg    public.config;
  v_key  text;
begin
  select * into cfg from public.config;
  select lp.pix_key into v_key
  from public.letter_pix lp join public.letters l on l.id = lp.letter_id
  where lp.letter_id = p_letter and l.status = 'published';
  if v_key is null then raise exception 'NOT_FOUND'; end if;

  if (select count(*) from public.pix_lookups
      where user_id = p_user and created_at > now() - interval '1 hour') >= cfg.max_pix_lookups_per_hour then
    raise exception 'RATE_LIMIT';
  end if;
  insert into public.pix_lookups (user_id, letter_id) values (p_user, p_letter);
  return v_key;
end $$;

-- Denuncia uma carta. Retorna true só na PRIMEIRA denúncia daquela carta
-- (é quando o Worker manda o e-mail ao admin).
create function public.report_letter(p_letter uuid, p_reporter uuid, p_reason text default 'golpe')
returns boolean language plpgsql as $$
declare
  cfg      public.config;
  v_author uuid;
  v_count  int;
begin
  select * into cfg from public.config;
  if now() > cfg.closes_at then raise exception 'CLOSED'; end if;

  select author_id into v_author from public.letters where id = p_letter and status = 'published';
  if v_author is null then raise exception 'NOT_FOUND'; end if;
  if v_author = p_reporter then raise exception 'OWN_LETTER'; end if;

  insert into public.reports (letter_id, reporter_id, reason) values (p_letter, p_reporter, p_reason)
  on conflict do nothing;
  if not found then return false; end if;

  update public.letters set report_count = report_count + 1 where id = p_letter
  returning report_count into v_count;

  if cfg.auto_hide_reports > 0 and v_count >= cfg.auto_hide_reports then
    update public.letters set status = 'hidden' where id = p_letter and status = 'published';
  end if;
  return v_count = 1;
end $$;

-- Mural: lista cartas publicadas, mais novas primeiro, por cursor.
-- Primeira página: p_before_at e p_before_id nulos. Próximas: os dois
-- valores da última carta recebida.
create function public.list_letters(
  p_continent text default null, p_country text default null, p_city text default null,
  p_before_at timestamptz default null, p_before_id uuid default null, p_limit int default 30
) returns table (
  id uuid, body text, continent text, country text, city text,
  nickname text, nice_count int, has_pix boolean, created_at timestamptz
) language sql stable as $$
  select l.id, l.body, l.continent, l.country, l.city, p.nickname, l.nice_count,
         exists (select 1 from public.letter_pix x where x.letter_id = l.id), l.created_at
  from public.letters l join public.profiles p on p.id = l.author_id
  where l.status = 'published'
    and (p_continent is null or l.continent = upper(p_continent))
    and (p_country   is null or l.country   = upper(p_country))
    and (p_city      is null or lower(l.city) = lower(btrim(p_city)))
    and (p_before_at is null or (l.created_at, l.id) < (p_before_at, p_before_id))
  order by l.created_at desc, l.id desc
  limit least(greatest(coalesce(p_limit, 30), 1), 50)
$$;

-- Uma carta (página /carta/<id>). Vazio = "Carta não encontrada".
create function public.get_letter(p_id uuid)
returns table (
  id uuid, body text, continent text, country text, city text,
  nickname text, nice_count int, has_pix boolean, created_at timestamptz
) language sql stable as $$
  select l.id, l.body, l.continent, l.country, l.city, p.nickname, l.nice_count,
         exists (select 1 from public.letter_pix x where x.letter_id = l.id), l.created_at
  from public.letters l join public.profiles p on p.id = l.author_id
  where l.id = p_id and l.status = 'published'
$$;

-- "Minhas cartas": inclui as removidas, para o autor ver o aviso.
create function public.my_letters(p_user uuid)
returns table (id uuid, body text, city text, country text, status text, nice_count int, created_at timestamptz)
language sql stable as $$
  select id, body, city, country, status, nice_count, created_at
  from public.letters where author_id = p_user
  order by created_at desc
$$;

create function public.delete_my_letter(p_letter uuid, p_user uuid)
returns boolean language sql as $$
  with d as (delete from public.letters where id = p_letter and author_id = p_user returning 1)
  select exists (select 1 from d)
$$;

-- Hora do servidor + estado do site, para a tela saber se mostra o Natal.
create function public.site_state()
returns table (server_now timestamptz, is_closed boolean, is_christmas boolean)
language sql stable as $$
  select now(), now() > closes_at, now() >= christmas_at from public.config
$$;

-- ---------------------------------------------------------------------
-- 6. Moderação (rodar no SQL Editor do Supabase)
--    select public.confirm_scam('<id da carta>');
--    select public.dismiss_reports('<id da carta>');
-- ---------------------------------------------------------------------
create function public.confirm_scam(p_letter uuid)
returns void language plpgsql as $$
declare v_author uuid;
begin
  update public.letters set status = 'removed' where id = p_letter returning author_id into v_author;
  if v_author is null then raise exception 'NOT_FOUND'; end if;
  update public.profiles set can_post = false where id = v_author;
  update public.reports  set status = 'confirmed' where letter_id = p_letter;
end $$;

create function public.dismiss_reports(p_letter uuid)
returns void language sql as $$
  update public.reports set status = 'archived' where letter_id = p_letter;
  update public.letters set status = 'published', report_count = 0
  where id = p_letter and status = 'hidden';
$$;

-- ---------------------------------------------------------------------
-- 7. search_path fixo em todas as funções (recomendação de segurança do
--    Supabase: impede que alguém "troque" uma tabela por outra de mesmo
--    nome em outro schema). Tudo acima já usa public.<nome>.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
  loop
    execute format('alter function %s set search_path = %L', f.sig, '');
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 8. Só o Worker (service_role) executa as funções
-- ---------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon, authenticated;
grant  execute on all functions in schema public to service_role;
