-- Testes automáticos das regras do banco. Cada teste falha com ERRO e para
-- tudo; se chegar ao fim, aparece "TODOS OS TESTES PASSARAM".
-- Rode só num banco LOCAL (npx supabase start), nunca no do site:
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/regras.sql
-- (ou cole o arquivo inteiro no SQL Editor do Supabase LOCAL em http://127.0.0.1:54323)
-- Tudo roda numa transação desfeita no final: não sobra nada.
\set ON_ERROR_STOP 1
\set QUIET 1
\pset tuples_only on
\pset format unaligned
begin;

-- ajudantes -------------------------------------------------------------------
create schema testes; -- some no rollback do final
create function testes.erro(cmd text, esperado text) returns void language plpgsql as $$
begin
  execute cmd;
  raise exception 'FALHOU: esperava o erro % em: %', esperado, cmd;
exception when others then
  if sqlerrm like 'FALHOU:%' then raise; end if;
  if sqlerrm <> esperado and sqlerrm not like '%' || esperado || '%' then
    raise exception 'FALHOU: esperava %, veio % em: %', esperado, sqlerrm, cmd;
  end if;
  raise notice 'ok - recusou com %', esperado;
end $$;

create function testes.ok(cond boolean, nome text) returns void language plpgsql as $$
begin
  if cond is not true then raise exception 'FALHOU: %', nome; end if;
  raise notice 'ok - %', nome;
end $$;

create function testes.carta(autor uuid, titulo text default 'Meu pedido', texto text default 'Querido Papai Noel',
                              fonte text default 'caveat', pix text default null)
returns uuid language sql as $$
  select public.create_letter(p_author => autor, p_title => titulo, p_body => texto, p_font => fonte,
                              p_continent => 'SA', p_country => 'BR', p_city => 'Palmas', p_pix_key => pix)
$$;

insert into auth.users (id) values
  ('11111111-1111-1111-1111-111111111111'),
  ('22222222-2222-2222-2222-222222222222'),
  ('33333333-3333-3333-3333-333333333333');
grant usage on schema testes to service_role, anon, authenticated;
grant execute on all functions in schema testes to service_role, anon, authenticated;
set role service_role;

select public.set_nickname('11111111-1111-1111-1111-111111111111', 'ana');
select public.set_nickname('22222222-2222-2222-2222-222222222222', 'bia');
select public.set_nickname('33333333-3333-3333-3333-333333333333', 'caio');
update public.config set letter_cooldown_seconds = 0;

\set ana '\'11111111-1111-1111-1111-111111111111\'::uuid'
\set bia '\'22222222-2222-2222-2222-222222222222\'::uuid'
\set caio '\'33333333-3333-3333-3333-333333333333\'::uuid'

-- escrever ---------------------------------------------------------------------
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', '')$$, 'TITLE_LENGTH');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', repeat('a', 61))$$, 'TITLE_LENGTH');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Oi', '')$$, 'BODY_LENGTH');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Oi', repeat('a', 501))$$, 'BODY_LENGTH');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Oi', 'Oi', 'comic-sans')$$, 'FONT_INVALID');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Oi', 'me liga 63 99999-1234')$$, 'CONTACT_INFO');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'veja www.golpe.com', 'Oi')$$, 'CONTACT_INFO');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Oi', 'Oi', 'caveat', '123.456.789-00')$$, 'PIX_NOT_RANDOM_KEY');
select testes.ok((select count(*) = 0 from public.letters), 'nenhuma tentativa inválida gravou carta');

select testes.carta(:ana, '  Uma bicicleta  ', 'Quero uma bicicleta', 'natal', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d') as ana1 \gset
select testes.ok((select title = 'Uma bicicleta' and font = 'natal' from public.letters where id = :'ana1'),
                  'título sem espaços nas pontas e letra escolhida salvos');
select testes.ok((select has_pix from public.list_letters() where id = :'ana1'), 'carta com Pix aparece com has_pix');
select testes.ok((select title from public.get_letter(:'ana1')) = 'Uma bicicleta', 'get_letter devolve o título');

-- uma carta por pessoa --------------------------------------------------------------
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Outra')$$, 'SEASON_LIMIT');
select testes.ok((select count(*) = 1 from public.letters where author_id = :ana), 'segunda carta da mesma pessoa recusada');
select testes.carta(:bia, 'Da Bia') as bia1 \gset
select testes.ok((select count(*) = 2 from public.list_letters()), 'outra pessoa consegue escrever a dela');

-- apagar ------------------------------------------------------------------------------
select testes.erro(format('select public.delete_my_letter(%L, %L, %L)', :'ana1', :ana, '   '), 'REASON_LENGTH');
select testes.erro(format('select public.delete_my_letter(%L, %L, %L)', :'ana1', :ana, repeat('a', 501)), 'REASON_LENGTH');
select testes.ok(not public.delete_my_letter(:'ana1', :bia, 'não é minha'), 'não apaga carta de outra pessoa');
select testes.ok((select count(*) = 1 from public.letters where id = :'ana1'), '... e a carta continua lá');
select testes.ok((select count(*) = 0 from public.deletion_reasons), '... e nenhum motivo foi guardado');

select testes.ok(public.delete_my_letter(:'ana1', :ana, '  Quero escrever melhor  '), 'apaga a própria carta com motivo');
select testes.ok((select count(*) = 0 from public.letters where id = :'ana1'), 'carta apagada de vez da tabela');
select testes.ok((select count(*) = 0 from public.letter_pix where letter_id = :'ana1'), 'chave Pix apagada junto');
select testes.ok((select count(*) = 0 from public.get_letter(:'ana1')), 'link antigo não encontra a carta');
select testes.ok((select count(*) = 0 from public.list_letters() where id = :'ana1'), 'carta some do mural');
select testes.ok((select count(*) = 0 from public.my_letters(:ana)), 'carta some de "Minhas cartas"');
select testes.ok((select reason = 'Quero escrever melhor' and user_id = :ana from public.deletion_reasons),
                  'motivo guardado, sem espaços nas pontas, com quem apagou');
select testes.ok(not public.delete_my_letter(:'ana1', :ana, 'de novo'), 'apagar duas vezes: a segunda devolve false');

-- escrever de novo depois de apagar ---------------------------------------------------
select testes.carta(:ana, 'Um patinete', 'Agora um patinete', 'maquina') as ana2 \gset
select testes.ok((select count(*) = 1 from public.my_letters(:ana)), 'depois de apagar, escreve outra');
select testes.erro($$select testes.carta('11111111-1111-1111-1111-111111111111', 'Terceira')$$, 'SEASON_LIMIT');

-- golpe confirmado ---------------------------------------------------------------------
select public.confirm_scam(:'bia1');
select testes.ok((select status = 'removed' from public.letters where id = :'bia1'), 'golpe confirmado: carta removida');
select testes.ok(not public.delete_my_letter(:'bia1', :bia, 'quero apagar'), 'carta removida por golpe não pode ser apagada');
select testes.ok((select count(*) = 1 from public.letters where id = :'bia1'), '... e continua guardada como registro');
select testes.erro($$select testes.carta('22222222-2222-2222-2222-222222222222', 'Nova')$$, 'BLOCKED');

-- voto e Pix continuam funcionando --------------------------------------------------------
select testes.ok(public.vote_nice(:'ana2', :caio) = 1, 'voto "foi bonzinho" conta');
select testes.erro(format('select public.vote_nice(%L, %L)', :'ana2', :ana), 'OWN_LETTER');

-- fechamento em 24/12 ------------------------------------------------------------------------
update public.config set closes_at = now() - interval '1 second';
select testes.erro($$select testes.carta('33333333-3333-3333-3333-333333333333', 'Tarde')$$, 'CLOSED');
select testes.ok(public.delete_my_letter(:'ana2', :ana, 'depois do fim'), 'depois de 24/12 ainda dá para apagar');
reset role;

-- ninguém de fora lê nada direto ---------------------------------------------------------------
set role anon;
select testes.erro('select count(*) from public.letters', 'permission denied');
select testes.erro('select count(*) from public.deletion_reasons', 'permission denied');
select testes.erro('select public.list_letters()', 'permission denied');
select testes.erro($$select public.delete_my_letter(gen_random_uuid(), gen_random_uuid(), 'x')$$, 'permission denied');
reset role;
set role authenticated;
select testes.erro('select count(*) from public.deletion_reasons', 'permission denied');
select testes.erro($$select public.create_letter(gen_random_uuid(), 'a', 'b', 'caveat', 'SA', 'BR')$$, 'permission denied');
reset role;

\echo
\echo TODOS OS TESTES PASSARAM
rollback;
