# Cartas para o Papai Noel

Mural público e open source de cartas ao Papai Noel: qualquer pessoa lê,
quem entra com GitHub ou Google escreve a sua. Site:
[cartasparapapainoel.com.br](https://cartasparapapainoel.com.br).

## Como funciona

```
navegador ──► Cloudflare Pages (site estático, pasta web/)
    │
    ├──► Supabase Auth (login GitHub/Google, devolve um token)
    │
    └──► Cloudflare Worker (API, pasta worker/)
              │  confere login + Turnstile
              └──► Supabase Postgres (funções com as regras)
```

- O navegador **nunca** acessa as tabelas direto. RLS fica ligado sem
  nenhuma política; só o Worker, com a chave `service_role`, chama as
  funções do banco.
- Limites, filtro de links/telefones e o encerramento (24/12 às 23:59,
  horário de Brasília) ficam **dentro do banco**, então não dá para
  burlar pelo navegador.
- Nenhuma senha é guardada. A chave Pix fica numa tabela separada e só
  sai pelo Worker para quem está logado.

## Estrutura

```
supabase/migrations/   tabelas, regras e funções do banco
supabase/tests/        teste rápido das regras (roda e desfaz tudo)
web/                   site (React + Vite)          — etapa 4
worker/                API (Cloudflare Worker)      — etapa 3
.env.example           nomes das variáveis, sem valores
```

## Rodar o banco localmente

Precisa de [Docker](https://docs.docker.com/get-docker/) e da
[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
supabase init        # só na primeira vez; responda "N" para as perguntas
supabase start       # sobe Postgres + Auth locais e aplica as migrations
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/smoke.sql
```

No teste, cada linha marcada `-- esperado: ERRO ...` deve mostrar esse erro.

## Moderação (admin)

Pelo SQL Editor do painel do Supabase:

```sql
select public.confirm_scam('<id da carta>');    -- golpe: remove a carta e bloqueia o autor
select public.dismiss_reports('<id da carta>'); -- não era golpe: arquiva e reexibe
update public.config set max_letters_per_day = 5; -- ajustar limites sem deploy
```

## Segredos

Nada de chave real neste repositório. Os valores ficam nos painéis da
Cloudflare e do Supabase; `.env.example` só lista os nomes. Se uma chave
secreta vazar, gere outra no painel e troque no Worker.

## Licença

[MIT](LICENSE)
