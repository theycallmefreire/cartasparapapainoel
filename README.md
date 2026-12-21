# Cartas para o Papai Noel

Mural público e open source de cartas ao Papai Noel: qualquer pessoa lê,
quem entra com GitHub ou Google escreve a sua. Site:
[cartasparapapainoel.com.br](https://cartasparapapainoel.com.br).

## Como funciona

```
navegador ──► Cloudflare Worker (pasta worker/)
    │           ├─ arquivos do site (web/dist), grátis e sem limite
    │           ├─ /api/*       API: confere login + Turnstile
    │           └─ /carta/<id>  página da carta com prévia para redes
    │                 └──► Supabase Postgres (funções com as regras)
    │
    └──► Supabase Auth (login GitHub/Google, devolve um token)
```

- O navegador **nunca** acessa as tabelas direto. RLS fica ligado sem
  nenhuma política; só o Worker, com a chave secreta (`sb_secret_...`),
  chama as funções do banco.
- Limites, filtro de links/telefones e o encerramento (24/12 às 23:59,
  horário de Brasília) ficam **dentro do banco**, então não dá para
  burlar pelo navegador.
- Nenhuma senha é guardada. A chave Pix fica numa tabela separada e só
  sai pelo Worker para quem está logado.

## Estrutura

```
supabase/migrations/   tabelas, regras e funções do banco
supabase/tests/        testes das regras do banco (roda e desfaz tudo)
web/                   site (React + Vite)
worker/                API + entrega do site (Cloudflare Worker)
.env.example           variáveis do site, sem valores
worker/.dev.vars.example  variáveis do Worker, sem valores
```

## Rodar o banco localmente

Precisa de [Docker](https://docs.docker.com/get-docker/) e da
[Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).

```bash
supabase init        # só na primeira vez; responda "N" para as perguntas
supabase start       # sobe Postgres + Auth locais e aplica as migrations
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -f supabase/tests/regras.sql
```

O teste para no primeiro erro (`FALHOU: ...`); se tudo der certo, termina com
`TODOS OS TESTES PASSARAM`.

## Rodar o site no seu computador

São dois terminais: um para a API (Worker) e outro para o site (Vite).

```bash
# terminal 1: API em http://localhost:8787
cd worker
npm install
cp .dev.vars.example .dev.vars   # e preencha a chave secreta do Supabase
npm run dev

# terminal 2: site em http://localhost:5173 (as chamadas /api vão para o terminal 1)
cd web
npm install
npm run dev
```

## Publicar

```bash
cd worker
npm run deploy    # monta o site (web/dist) e publica o Worker com ele
```

Antes da primeira publicação, cadastre os segredos (cada comando pede o valor):
`npx wrangler secret put SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_KEY`,
`RESEND_API_KEY` e `SCAM_ALERT_EMAIL`.

## Testes

São três conjuntos, do mais rápido ao mais completo:

| Comando | O que testa |
|---|---|
| `cd worker` e `npm test` | A API (Worker) sem internet: login, escrever, uma carta por pessoa, apagar com motivo, limpeza do cache ao apagar/escrever, Pix, denúncia, página `/carta/<id>`. |
| `cd web` e `npm run test:e2e` | O site num navegador de verdade, clicando como uma pessoa, contra uma API de teste (`web/e2e/mock-api.mjs`): mural, escrever com título e letra, X do aviso, uma carta só, apagar pela página / por "Minhas cartas" / por "Você já mandou", cancelar, conta com 2 cartas, cache atrasado, 24/12. Na primeira vez rode `npx playwright install chromium`. |
| `supabase/tests/regras.sql` | As regras dentro do banco (veja "Rodar o banco localmente"). |

## Rodar e testar a API (worker/)

```bash
cd worker
npm install
npm test               # testes da API, sem internet
cp .dev.vars.example .dev.vars   # e preencha a chave secreta do Supabase
npm run dev            # API em http://localhost:8787
```

Rotas: `GET /api/state`, `GET /api/geo`, `GET /api/letters`,
`GET /api/letters/:id`, `POST /api/letters`, `POST /api/letters/:id/nice`,
`GET /api/letters/:id/pix`, `POST /api/letters/:id/report`, `GET /api/me`,
`PUT /api/me/nickname`, `GET /api/me/letters`, `DELETE /api/me/letters/:id`.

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
