-- Teste rápido das regras do banco. Rode só no banco LOCAL (supabase start):
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/smoke.sql
-- Tudo roda dentro de uma transação desfeita no final: não sobra nada.
-- Linhas com 'esperado: ERRO' devem mostrar aquele erro.
begin;
\set ON_ERROR_STOP 0
\set ON_ERROR_ROLLBACK on
\set a '11111111-1111-1111-1111-111111111111'
\set b '22222222-2222-2222-2222-222222222222'
insert into auth.users values (:'a'), (:'b');
set role service_role;
select set_nickname(:'a', 'Guilherme');
select set_nickname(:'b', 'guilherme');   -- esperado: ERRO NICKNAME_TAKEN
select set_nickname(:'b', 'ana maria');   -- esperado: ERRO NICKNAME_INVALID
select set_nickname(:'b', 'Ana_Maria');
update config set letter_cooldown_seconds = 0;
-- cartas
select create_letter(:'a', '  Querido Papai Noel, quero uma bicicleta  ', 'sa', 'br', 'Palmas', 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d') as l1 \gset
select create_letter(:'a', 'me liga 63 99999-1234', 'SA', 'BR');        -- esperado: ERRO CONTACT_INFO
select create_letter(:'a', 'veja www.golpe.com', 'SA', 'BR');           -- esperado: ERRO CONTACT_INFO
select create_letter(:'a', 'pix no 123.456.789-00', 'SA', 'BR', null, '12345678900'); -- esperado: ERRO CONTACT_INFO
select create_letter(:'a', 'Quero um videogame', 'SA', 'BR', null, '123.456.789-00'); -- esperado: ERRO PIX_NOT_RANDOM_KEY
select create_letter(:'a', '', 'SA', 'BR');                              -- esperado: ERRO BODY_LENGTH
select create_letter(:'a', repeat('a', 501), 'SA', 'BR');                -- esperado: ERRO BODY_LENGTH
select create_letter(:'a', 'Segunda carta, nasci em 2016', 'SA', 'BR', 'São Paulo');
select create_letter(:'a', 'Terceira carta', 'NA', 'US', 'Chicago');
select create_letter(:'a', 'Quarta carta', 'SA', 'BR');                 -- esperado: ERRO DAILY_LIMIT
select count(*) as letters_a from letters;
select id, body, city, nickname, nice_count, has_pix from list_letters();
select count(*) as br from list_letters(p_country => 'br');
select count(*) as chicago from list_letters(p_city => 'chicago');
-- votos
select vote_nice(:'l1', :'b') as votos;
select vote_nice(:'l1', :'b') as votos_repetido;
select vote_nice(:'l1', :'a');                                            -- esperado: ERRO OWN_LETTER
-- pix
select get_pix(:'l1', :'b') as pix;
-- denúncia
select report_letter(:'l1', :'b') as primeira;
select report_letter(:'l1', :'b') as repetida;
update config set auto_hide_reports = 1; select dismiss_reports(:'l1');
select status from letters where id = :'l1';
-- golpe confirmado
select confirm_scam(:'l1');
select count(*) as visivel from get_letter(:'l1');
select get_pix(:'l1', :'b');                                              -- esperado: ERRO NOT_FOUND
select status from my_letters(:'a') order by created_at limit 1;
select can_post from profiles where id = :'a';
-- encerramento
update config set closes_at = now() - interval '1 second';
select * from site_state();
select create_letter(:'b', 'Depois do prazo', 'SA', 'BR');             -- esperado: ERRO CLOSED
reset role;
-- acesso direto bloqueado
set role anon; select count(*) from letters;  -- permission denied
select list_letters();                         -- permission denied
reset role;
set role authenticated; select * from letter_pix; reset role;
rollback;
