-- =====================================================================
-- Título e fonte da carta + uma carta por pessoa + motivo ao apagar.
-- =====================================================================

-- 1. Colunas novas. Cartas que já existem recebem o título padrão.
alter table public.letters
  add column title text not null default 'Querido Papai Noel'
    check (char_length(title) between 1 and 60 and title = btrim(title)),
  add column font text not null default 'caveat'
    check (font in ('caveat', 'kalam', 'dancing', 'maquina', 'patrick', 'natal'));

-- 2. Uma carta por pessoa nesta temporada.
--    (Quem apagar a própria carta pode escrever outra: funciona como "editar".)
update public.config set max_letters_per_season = 1, max_letters_per_day = 1;

-- 3. Funções com título e fonte. Mudam os parâmetros/colunas, então
--    é preciso apagar e criar de novo.
drop function public.create_letter(uuid, text, text, text, text, text);
drop function public.list_letters(text, text, text, timestamptz, uuid, int);
drop function public.get_letter(uuid);
drop function public.my_letters(uuid);

create function public.create_letter(
  p_author uuid, p_title text, p_body text, p_font text, p_continent text, p_country text,
  p_city text default null, p_pix_key text default null
) returns uuid language plpgsql set search_path = '' as $$
declare
  cfg      public.config;
  v_title  text := btrim(coalesce(p_title, ''));
  v_body   text := btrim(coalesce(p_body, ''));
  v_font   text := coalesce(nullif(btrim(p_font), ''), 'caveat');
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

  if (select count(*) from public.letters where author_id = p_author) >= cfg.max_letters_per_season then
    raise exception 'SEASON_LIMIT';
  end if;

  if char_length(v_title) not between 1 and 60 then raise exception 'TITLE_LENGTH'; end if;
  if char_length(v_body) not between 1 and 500 then raise exception 'BODY_LENGTH'; end if;
  if v_font not in ('caveat', 'kalam', 'dancing', 'maquina', 'patrick', 'natal') then
    raise exception 'FONT_INVALID';
  end if;
  if public._has_contact_info(v_title) or public._has_contact_info(v_body) then
    raise exception 'CONTACT_INFO';
  end if;

  if exists (select 1 from public.letters
             where author_id = p_author
               and created_at > now() - make_interval(secs => cfg.letter_cooldown_seconds)) then
    raise exception 'COOLDOWN';
  end if;
  if (select count(*) from public.letters
      where author_id = p_author and created_at > now() - interval '24 hours') >= cfg.max_letters_per_day then
    raise exception 'DAILY_LIMIT';
  end if;

  insert into public.letters (author_id, title, body, font, continent, country, city)
  values (p_author, v_title, v_body, v_font, upper(p_continent), upper(p_country), v_city)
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

create function public.list_letters(
  p_continent text default null, p_country text default null, p_city text default null,
  p_before_at timestamptz default null, p_before_id uuid default null, p_limit int default 30
) returns table (
  id uuid, title text, body text, font text, continent text, country text, city text,
  nickname text, nice_count int, has_pix boolean, created_at timestamptz
) language sql stable set search_path = '' as $$
  select l.id, l.title, l.body, l.font, l.continent, l.country, l.city, p.nickname, l.nice_count,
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

create function public.get_letter(p_id uuid)
returns table (
  id uuid, title text, body text, font text, continent text, country text, city text,
  nickname text, nice_count int, has_pix boolean, created_at timestamptz
) language sql stable set search_path = '' as $$
  select l.id, l.title, l.body, l.font, l.continent, l.country, l.city, p.nickname, l.nice_count,
         exists (select 1 from public.letter_pix x where x.letter_id = l.id), l.created_at
  from public.letters l join public.profiles p on p.id = l.author_id
  where l.id = p_id and l.status = 'published'
$$;

create function public.my_letters(p_user uuid)
returns table (
  id uuid, title text, body text, font text, city text, country text,
  status text, nice_count int, created_at timestamptz
) language sql stable set search_path = '' as $$
  select id, title, body, font, city, country, status, nice_count, created_at
  from public.letters where author_id = p_user
  order by created_at desc
$$;

-- 4. Apagar a própria carta pede um motivo (texto livre, só a equipe vê).
--    Carta removida por golpe não pode ser apagada pela pessoa (fica como registro).
create table public.deletion_reasons (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete set null,
  reason     text not null check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table public.deletion_reasons enable row level security;
revoke all on public.deletion_reasons from anon, authenticated;
grant all on public.deletion_reasons to service_role;

drop function public.delete_my_letter(uuid, uuid);
create function public.delete_my_letter(p_letter uuid, p_user uuid, p_reason text)
returns boolean language plpgsql set search_path = '' as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v_reason) not between 1 and 500 then raise exception 'REASON_LENGTH'; end if;
  delete from public.letters where id = p_letter and author_id = p_user and status <> 'removed';
  if not found then return false; end if;
  insert into public.deletion_reasons (user_id, reason) values (p_user, v_reason);
  return true;
end $$;

-- Para ler os motivos (SQL Editor):
--   select created_at, reason from deletion_reasons order by created_at desc;

-- 5. Só o Worker (service_role) executa as funções novas.
revoke execute on function public.create_letter(uuid, text, text, text, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.list_letters(text, text, text, timestamptz, uuid, int) from public, anon, authenticated;
revoke execute on function public.get_letter(uuid) from public, anon, authenticated;
revoke execute on function public.my_letters(uuid) from public, anon, authenticated;
revoke execute on function public.delete_my_letter(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.create_letter(uuid, text, text, text, text, text, text, text) to service_role;
grant execute on function public.list_letters(text, text, text, timestamptz, uuid, int) to service_role;
grant execute on function public.get_letter(uuid) to service_role;
grant execute on function public.my_letters(uuid) to service_role;
grant execute on function public.delete_my_letter(uuid, uuid, text) to service_role;
