// API e site de cartasparapapainoel.com.br, num único Cloudflare Worker.
//
//   /api/*        API (este arquivo)
//   /carta/<id>   página da carta, com a prévia para redes sociais
//   o resto       arquivos do site (web/dist), entregues direto pela Cloudflare
//
// Toda regra de negócio (limites, encerramento, filtro de conteúdo) está nas
// funções do banco. O Worker confere login e Turnstile, valida o formato dos
// dados, chama o banco e guarda as leituras públicas em cache.

import { requireUser } from './auth';
import { CONTINENT_BY_COUNTRY } from './continents';
import { sendScamAlert } from './email';
import type { Env } from './env';
import { HttpError, errorResponse, isUuid, json, optionalText, readJson } from './http';
import { countryName, excerpt, injectMeta } from './og';
import { pixCopiaECola } from './pix';
import { rpc } from './supabase';
import { verifyTurnstile } from './turnstile';

const CONTINENTS = new Set(['AF', 'AN', 'AS', 'EU', 'NA', 'OC', 'SA']);
const REPORT_REASONS = new Set(['golpe', 'ofensivo', 'dados_pessoais', 'outro']);
const FONTS = new Set(['caveat', 'kalam', 'dancing', 'maquina', 'patrick', 'natal']);
const LIST_CACHE_SECONDS = 30;
const STATE_CACHE_SECONDS = 30;

interface LetterRow {
  id: string;
  title: string;
  body: string;
  font: string;
  continent: string;
  country: string;
  city: string | null;
  nickname: string;
  nice_count: number;
  has_pix: boolean;
  created_at: string;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(req, env, ctx, url);
      if (url.pathname.startsWith('/carta/') && req.method === 'GET') return await letterPage(env, ctx, url);
      return env.ASSETS.fetch(req);
    } catch (e) {
      if (e instanceof HttpError) return errorResponse(e);
      console.error('erro inesperado', e);
      return errorResponse(new HttpError(500, 'INTERNAL', 'Algo deu errado. Tente de novo.'));
    }
  },
} satisfies ExportedHandler<Env>;

// ---------------------------------------------------------------------------
// Rotas da API
// ---------------------------------------------------------------------------
async function handleApi(req: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const parts = url.pathname.replace(/\/+$/, '').split('/').slice(2); // tira "" e "api"
  const method = req.method;
  const [a, b, c] = parts;

  // Público ---------------------------------------------------------------
  if (a === 'state' && !b && method === 'GET') {
    return cached(ctx, `${url.origin}/__cache/state`, STATE_CACHE_SECONDS, async () => {
      const [row] = await rpc<Array<Record<string, unknown>>>(env, 'site_state');
      return json(row, 200, publicCache(STATE_CACHE_SECONDS));
    });
  }

  if (a === 'geo' && !b && method === 'GET') {
    // País e cidade aproximados da conexão, só para pré-preencher o formulário.
    const cf = (req as Request & { cf?: { country?: string; city?: string } }).cf;
    const country = cf?.country && CONTINENT_BY_COUNTRY[cf.country] ? cf.country : null;
    return json({ country, city: cf?.city ?? null });
  }

  if (a === 'letters' && !b && method === 'GET') return listLetters(env, ctx, url);
  if (a === 'letters' && isUuid(b) && !c && method === 'GET') {
    return cached(ctx, `${url.origin}/__cache/letter/${b.toLowerCase()}`, LIST_CACHE_SECONDS, async () => {
      const row = await getLetter(env, b);
      if (!row) throw new HttpError(404, 'NOT_FOUND', 'Carta não encontrada.');
      return json(row, 200, publicCache(LIST_CACHE_SECONDS));
    });
  }

  // Precisa de login --------------------------------------------------------
  if (a === 'letters' && !b && method === 'POST') {
    const user = await requireUser(req, env);
    const input = await readJson(req);
    await verifyTurnstile(input.turnstile_token, req.headers.get('CF-Connecting-IP'), env);

    if (typeof input.title !== 'string' || !input.title.trim()) {
      throw new HttpError(400, 'TITLE_LENGTH', 'Dê um título para a sua carta.');
    }
    if (typeof input.body !== 'string') throw new HttpError(400, 'BODY_LENGTH', 'Escreva a sua carta.');
    const font = typeof input.font === 'string' && FONTS.has(input.font) ? input.font : 'caveat';
    const country = typeof input.country === 'string' ? input.country.toUpperCase() : '';
    const continent = CONTINENT_BY_COUNTRY[country];
    if (!continent) throw new HttpError(400, 'BAD_COUNTRY', 'Escolha um país da lista.');

    const id = await rpc<string>(env, 'create_letter', {
      p_author: user,
      p_title: input.title,
      p_body: input.body,
      p_font: font,
      p_continent: continent,
      p_country: country,
      p_city: optionalText(input.city, 80, 'cidade'),
      p_pix_key: optionalText(input.pix_key, 64, 'chave Pix'),
    });
    // a carta nova aparece no mural na hora (neste data center), sem esperar o cache vencer
    ctx.waitUntil(purgeLetter(url.origin, id, { continent, country, city: optionalText(input.city, 80, 'cidade') }));
    return json({ id }, 201);
  }

  if (a === 'letters' && isUuid(b) && c === 'nice' && method === 'POST') {
    const user = await requireUser(req, env);
    const niceCount = await rpc<number>(env, 'vote_nice', { p_letter: b, p_voter: user });
    return json({ nice_count: niceCount });
  }

  if (a === 'letters' && isUuid(b) && c === 'pix' && method === 'GET') {
    // A chave só sai daqui: para quem está logado e clicou no botão.
    const user = await requireUser(req, env);
    const key = await rpc<string>(env, 'get_pix', { p_letter: b, p_user: user });
    return json({ pix_key: key, copia_e_cola: pixCopiaECola(key) });
  }

  if (a === 'letters' && isUuid(b) && c === 'report' && method === 'POST') {
    const user = await requireUser(req, env);
    const input = await readJson(req);
    const reason = typeof input.reason === 'string' && REPORT_REASONS.has(input.reason) ? input.reason : 'golpe';
    const isFirst = await rpc<boolean>(env, 'report_letter', { p_letter: b, p_reporter: user, p_reason: reason });
    if (isFirst) ctx.waitUntil(sendScamAlert(env, b.toLowerCase(), reason));
    return json({ ok: true });
  }

  if (a === 'me' && !b && method === 'GET') {
    const user = await requireUser(req, env);
    const [profile] = await rpc<Array<{ nickname: string; can_post: boolean }>>(env, 'get_profile', { p_user: user });
    return json({ nickname: profile?.nickname ?? null, can_post: profile?.can_post ?? true });
  }

  if (a === 'me' && b === 'nickname' && !c && method === 'PUT') {
    const user = await requireUser(req, env);
    const input = await readJson(req);
    if (typeof input.nickname !== 'string') throw new HttpError(400, 'NICKNAME_INVALID', 'Escolha um apelido.');
    await rpc(env, 'set_nickname', { p_user: user, p_nickname: input.nickname });
    return json({ nickname: input.nickname.trim() });
  }

  if (a === 'me' && b === 'letters' && !c && method === 'GET') {
    const user = await requireUser(req, env);
    return json(await rpc(env, 'my_letters', { p_user: user }));
  }

  if (a === 'me' && b === 'letters' && isUuid(c) && method === 'DELETE') {
    const user = await requireUser(req, env);
    const input = await readJson(req);
    const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
    if (!reason) throw new HttpError(400, 'REASON_LENGTH', 'Conte por que você quer apagar a carta.');
    // guarda onde a carta estava, para tirar do cache os murais em que ela aparecia
    const before = await getLetter(env, c).catch(() => null);
    const deleted = await rpc<boolean>(env, 'delete_my_letter', { p_letter: c, p_user: user, p_reason: reason });
    if (!deleted) throw new HttpError(404, 'NOT_FOUND', 'Carta não encontrada.');
    await purgeLetter(url.origin, c, before ?? {});
    return json({ ok: true });
  }

  throw new HttpError(404, 'NO_ROUTE', 'Endereço não encontrado.');
}

// ---------------------------------------------------------------------------
// Mural: valida os filtros e monta uma chave de cache normalizada, para que
// "?pais=br" e "?country=BR" caiam na mesma entrada do cache.
// ---------------------------------------------------------------------------
async function listLetters(env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const q = url.searchParams;
  const continent = q.get('continent')?.toUpperCase() || null;
  const country = q.get('country')?.toUpperCase() || null;
  const city = optionalText(q.get('city'), 80, 'cidade');
  const beforeAt = q.get('before_at') || null;
  const beforeId = q.get('before_id') || null;

  if (continent && !CONTINENTS.has(continent)) throw new HttpError(400, 'BAD_INPUT', 'Continente inválido.');
  if (country && !CONTINENT_BY_COUNTRY[country]) throw new HttpError(400, 'BAD_INPUT', 'País inválido.');
  if ((beforeAt === null) !== (beforeId === null)) throw new HttpError(400, 'BAD_INPUT', 'Paginação inválida.');
  if (beforeAt && (Number.isNaN(Date.parse(beforeAt)) || !isUuid(beforeId))) {
    throw new HttpError(400, 'BAD_INPUT', 'Paginação inválida.');
  }

  const key = listCacheKey(url.origin, { continent, country, city, beforeAt, beforeId });

  return cached(ctx, key, LIST_CACHE_SECONDS, async () => {
    const rows = await rpc<LetterRow[]>(env, 'list_letters', {
      p_continent: continent,
      p_country: country,
      p_city: city,
      p_before_at: beforeAt,
      p_before_id: beforeId,
      p_limit: 30,
    });
    return json(rows, 200, publicCache(LIST_CACHE_SECONDS));
  });
}

function listCacheKey(
  origin: string,
  f: { continent?: string | null; country?: string | null; city?: string | null; beforeAt?: string | null; beforeId?: string | null },
): string {
  const key = new URL(`${origin}/__cache/letters`);
  const parts = {
    continent: f.continent?.toUpperCase() ?? null,
    country: f.country?.toUpperCase() ?? null,
    city: f.city?.trim().toLowerCase() || null,
    beforeAt: f.beforeAt ?? null,
    beforeId: f.beforeId ?? null,
  };
  for (const [k, v] of Object.entries(parts)) if (v) key.searchParams.set(k, v);
  return key.toString();
}

/**
 * Tira do cache (deste data center) tudo que mostra esta carta: a própria
 * carta, a página dela e a primeira página de cada mural filtrado em que ela
 * aparece (sem filtro, por continente, país, cidade e as combinações).
 */
export async function purgeLetter(
  origin: string,
  id: string,
  place: { continent?: string | null; country?: string | null; city?: string | null },
): Promise<void> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!cache) return;
  const keys = [`${origin}/__cache/letter/${id.toLowerCase()}`, `${origin}/__cache/page/${id.toLowerCase()}`];
  const options = [place.continent, place.country, place.city];
  for (let mask = 0; mask < 8; mask++) {
    const [continent, country, city] = options.map((v, i) => (mask & (1 << i) ? v : null));
    if ([continent, country, city].some((v, i) => mask & (1 << i) && !v)) continue;
    keys.push(listCacheKey(origin, { continent, country, city }));
  }
  await Promise.all(keys.map((k) => cache.delete(new Request(k)).catch(() => false)));
}

async function getLetter(env: Env, id: string): Promise<LetterRow | null> {
  const rows = await rpc<LetterRow[]>(env, 'get_letter', { p_id: id });
  return rows[0] ?? null;
}

// ---------------------------------------------------------------------------
// /carta/<id>: o mesmo index.html do site, com título e prévia desta carta.
// Carta removida ou inexistente: mesma página, código 404 (o site mostra
// "Carta não encontrada" e as redes param de exibir a prévia).
// ---------------------------------------------------------------------------
async function letterPage(env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const id = url.pathname.split('/')[2] ?? '';
  return cached(ctx, `${url.origin}/__cache/page/${id.toLowerCase()}`, LIST_CACHE_SECONDS, async () => {
    const indexRes = await env.ASSETS.fetch(new Request(new URL('/', url)));
    const html = await indexRes.text();

    let row: LetterRow | null = null;
    try {
      row = isUuid(id) ? await getLetter(env, id) : null;
    } catch (e) {
      // Banco fora do ar: entrega o site mesmo assim (sem a prévia desta
      // carta); a própria página tenta carregar a carta de novo.
      console.error('prévia da carta indisponível', e);
      return new Response(html, {
        status: 200,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    if (!row) {
      return new Response(html, {
        status: 404,
        headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
      });
    }

    const place = [row.city, countryName(row.country)].filter(Boolean).join(', ');
    const page = injectMeta(html, {
      title: `${row.title}: carta de @${row.nickname}${place ? `, ${place}` : ''} para o Papai Noel`,
      description: excerpt(row.body),
      url: `${env.SITE_URL}/carta/${row.id}`,
      image: `${env.SITE_URL}/og.png`,
    });
    return new Response(page, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8', ...publicCache(LIST_CACHE_SECONDS) },
    });
  });
}

// ---------------------------------------------------------------------------
// Cache da Cloudflare: guarda respostas públicas por alguns segundos em cada
// data center. Mil pessoas abrindo o mural no mesmo minuto = 1 consulta ao banco.
// ---------------------------------------------------------------------------
function publicCache(seconds: number): Record<string, string> {
  return { 'Cache-Control': `public, max-age=${seconds}` };
}

async function cached(
  ctx: ExecutionContext,
  key: string,
  seconds: number,
  produce: () => Promise<Response>,
): Promise<Response> {
  const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  const cacheKey = new Request(key);
  if (cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return forBrowser(hit);
  }
  const res = await produce();
  if (cache && res.status === 200) {
    const copy = new Response(res.clone().body, res);
    copy.headers.set('Cache-Control', `public, max-age=${seconds}`);
    ctx.waitUntil(cache.put(cacheKey, copy));
  }
  return forBrowser(res);
}

// O cache fica só na Cloudflare (que dá para limpar ao apagar uma carta).
// O navegador sempre pergunta de novo, para não mostrar carta já apagada.
function forBrowser(res: Response): Response {
  if (res.headers.get('Cache-Control') === 'no-store') return res;
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'no-cache');
  return out;
}
