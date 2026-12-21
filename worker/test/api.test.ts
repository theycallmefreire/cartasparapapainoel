// Testes da API sem internet: o "fetch" para Supabase, Turnstile e Resend é
// simulado, e cada teste confere o que o Worker pediu e o que respondeu.
import { SignJWT, exportJWK, generateKeyPair } from 'jose';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { _resetJwksCache } from '../src/auth';
import worker from '../src/index';
import { crc16, pixCopiaECola } from '../src/pix';
import { escapeHtml, injectMeta } from '../src/og';

const SUPA = 'https://teste.supabase.co';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const LETTER_ID = 'a12785ad-87b9-4486-8738-d71166159911';
const PIX_KEY = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

const INDEX_HTML =
  '<!doctype html><html><head><title>Cartas para o Papai Noel</title>' +
  '<meta property="og:title" content="Cartas" data-og-default></head><body><div id="root"></div></body></html>';

const env = {
  ASSETS: { fetch: async () => new Response(INDEX_HTML, { headers: { 'Content-Type': 'text/html' } }) },
  SUPABASE_URL: SUPA,
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
  SUPABASE_SECRET_KEY: 'sb_secret_x',
  TURNSTILE_SECRET_KEY: 'turnstile_secret',
  RESEND_API_KEY: 're_x',
  SCAM_ALERT_EMAIL: 'admin@exemplo.com',
  ALERT_FROM_EMAIL: 'alertas@exemplo.com',
  SITE_URL: 'https://cartasparapapainoel.com.br',
} as any;

let privateKey: CryptoKey;
let jwks: unknown;
let pending: Promise<unknown>[] = [];
const ctx = { waitUntil: (p: Promise<unknown>) => pending.push(p), passThroughOnException() {} } as any;

type Call = { url: string; init?: RequestInit; body?: any };
let calls: Call[] = [];
let rpcHandler: (fn: string, args: any) => { status?: number; body: unknown };
let turnstileOk = true;

beforeAll(async () => {
  const pair = await generateKeyPair('ES256');
  privateKey = pair.privateKey as CryptoKey;
  jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'ES256', use: 'sig' }] };
});

beforeEach(() => {
  calls = [];
  pending = [];
  turnstileOk = true;
  rpcHandler = () => ({ body: null });
  _resetJwksCache();
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const raw = init?.body;
    let body: any = raw;
    if (typeof raw === 'string') body = JSON.parse(raw);
    calls.push({ url, init, body });

    if (url.endsWith('/auth/v1/.well-known/jwks.json')) return Response.json(jwks);
    if (url.includes('/rest/v1/rpc/')) {
      const fn = url.split('/rpc/')[1];
      const r = rpcHandler(fn, body);
      return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
    }
    if (url.includes('turnstile/v0/siteverify')) return Response.json({ success: turnstileOk });
    if (url.startsWith('https://api.resend.com/')) return Response.json({ id: 'email_1' });
    throw new Error(`fetch inesperado: ${url}`);
  });
});

afterEach(() => vi.unstubAllGlobals());

async function token(opts: { exp?: string; iss?: string; sub?: string } = {}) {
  return new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256', kid: 'k1' })
    .setSubject(opts.sub ?? USER_ID)
    .setIssuer(opts.iss ?? `${SUPA}/auth/v1`)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '1h')
    .sign(privateKey);
}

async function call(path: string, init: RequestInit = {}, auth?: string) {
  const headers = new Headers(init.headers);
  if (auth) headers.set('Authorization', `Bearer ${auth}`);
  const res = await worker.fetch(new Request(`https://cartasparapapainoel.com.br${path}`, { ...init, headers }), env, ctx);
  await Promise.all(pending);
  return res;
}

const rpcCalls = () => calls.filter((c) => c.url.includes('/rpc/'));

describe('Pix', () => {
  it('CRC16 confere com o valor de referência do padrão', () => {
    expect(crc16('123456789')).toBe('29B1');
  });
  it('gera um copia-e-cola válido com a chave', () => {
    const code = pixCopiaECola(PIX_KEY);
    expect(code.startsWith('000201')).toBe(true);
    expect(code).toContain(`0136${PIX_KEY}`);
    expect(code).toContain('5303986');
    const body = code.slice(0, -4);
    expect(body.endsWith('6304')).toBe(true);
    expect(code.slice(-4)).toBe(crc16(body));
  });
});

describe('Prévia da carta (og)', () => {
  it('escapa HTML vindo da carta', () => {
    expect(escapeHtml('"><script>alert(1)</script>')).toBe('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
  it('troca o título e remove as tags padrão', () => {
    const out = injectMeta(INDEX_HTML, { title: 'T', description: 'D', url: 'U', image: 'I' });
    expect(out).toContain('<title>T</title>');
    expect(out).not.toContain('data-og-default');
    expect(out).toContain('<meta property="og:description" content="D">');
  });
});

describe('Leitura pública', () => {
  it('lista cartas com filtros normalizados', async () => {
    rpcHandler = () => ({ body: [{ id: LETTER_ID, body: 'Oi', nickname: 'gui' }] });
    const res = await call('/api/letters?country=br&city=%20S%C3%A3o%20Paulo%20');
    expect(res.status).toBe(200);
    expect(await res.json()).toHaveLength(1);
    const [c] = rpcCalls();
    expect(c.url).toBe(`${SUPA}/rest/v1/rpc/list_letters`);
    expect(c.body).toMatchObject({ p_country: 'BR', p_city: 'São Paulo', p_continent: null, p_limit: 30 });
    // chave secreta só no apikey, nunca no Authorization
    const h = new Headers(c.init!.headers);
    expect(h.get('apikey')).toBe('sb_secret_x');
    expect(h.get('Authorization')).toBeNull();
  });

  it('banco inalcançável: 502 com mensagem clara', async () => {
    rpcHandler = () => {
      throw new TypeError('fetch failed');
    };
    const res = await call('/api/state');
    expect(res.status).toBe(502);
    expect(((await res.json()) as any).error).toBe('UPSTREAM');
  });

  it('recusa país inexistente e paginação pela metade', async () => {
    expect((await call('/api/letters?country=XX')).status).toBe(400);
    expect((await call('/api/letters?before_at=2026-12-20T00:00:00Z')).status).toBe(400);
    expect(rpcCalls()).toHaveLength(0);
  });

  it('carta inexistente responde 404', async () => {
    rpcHandler = () => ({ body: [] });
    expect((await call(`/api/letters/${LETTER_ID}`)).status).toBe(404);
  });
});

describe('Login', () => {
  it('sem token: 401 e nada chega ao banco', async () => {
    const res = await call('/api/letters', { method: 'POST', body: '{}' });
    expect(res.status).toBe(401);
    expect(rpcCalls()).toHaveLength(0);
  });
  it('token vencido: 401', async () => {
    const t = await token({ exp: '-1m' });
    expect((await call('/api/me', {}, t)).status).toBe(401);
  });
  it('token de outro projeto: 401', async () => {
    const t = await token({ iss: 'https://outro.supabase.co/auth/v1' });
    expect((await call('/api/me', {}, t)).status).toBe(401);
  });
  it('token válido: o banco recebe o id do usuário', async () => {
    rpcHandler = () => ({ body: [{ nickname: 'gui', can_post: true }] });
    const res = await call('/api/me', {}, await token());
    expect(await res.json()).toEqual({ nickname: 'gui', can_post: true });
    expect(rpcCalls()[0].body).toEqual({ p_user: USER_ID });
  });
});

describe('Escrever carta', () => {
  const send = async (payload: object) =>
    call('/api/letters', { method: 'POST', body: JSON.stringify(payload) }, await token());

  it('sem Turnstile válido: 403 e nada chega ao banco', async () => {
    turnstileOk = false;
    const res = await send({ title: 'Oi', body: 'Oi', country: 'BR', turnstile_token: 'x' });
    expect(res.status).toBe(403);
    expect(rpcCalls()).toHaveLength(0);
  });

  it('cria a carta com o continente calculado pelo país', async () => {
    rpcHandler = () => ({ body: LETTER_ID });
    const res = await send({ title: 'Minha bicicleta', font: 'natal', body: 'Quero uma bicicleta', country: 'us', city: 'Chicago', turnstile_token: 'ok' });
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: LETTER_ID });
    expect(rpcCalls()[0].body).toMatchObject({
      p_author: USER_ID,
      p_title: 'Minha bicicleta',
      p_font: 'natal',
      p_country: 'US',
      p_continent: 'NA',
      p_city: 'Chicago',
      p_pix_key: null,
    });
  });

  it('traduz o erro do banco para uma mensagem em português', async () => {
    rpcHandler = () => ({ status: 400, body: { code: 'P0001', message: 'CONTACT_INFO' } });
    const res = await send({ title: 'Oi', body: 'me liga', country: 'BR', turnstile_token: 'ok' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      error: 'CONTACT_INFO',
      message: 'Não coloque links, e-mails ou telefones na carta nem no título.',
    });
  });

  it('segunda carta da mesma pessoa: 409 com aviso', async () => {
    rpcHandler = () => ({ status: 400, body: { code: 'P0001', message: 'SEASON_LIMIT' } });
    const res = await send({ title: 'Outra', body: 'Oi', country: 'BR', turnstile_token: 'ok' });
    expect(res.status).toBe(409);
  });

  it('sem título: 400 e nada chega ao banco', async () => {
    const res = await send({ title: '   ', body: 'Oi', country: 'BR', turnstile_token: 'ok' });
    expect(res.status).toBe(400);
    expect(rpcCalls()).toHaveLength(0);
  });

  it('fonte desconhecida vira a padrão', async () => {
    rpcHandler = () => ({ body: LETTER_ID });
    await send({ title: 'Oi', font: '<script>', body: 'Oi', country: 'BR', turnstile_token: 'ok' });
    expect(rpcCalls()[0].body.p_font).toBe('caveat');
  });

  it('erro desconhecido do banco não vaza detalhes', async () => {
    rpcHandler = () => ({ status: 500, body: { message: 'relation "x" does not exist' } });
    const res = await send({ title: 'Oi', body: 'Oi', country: 'BR', turnstile_token: 'ok' });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('relation');
  });

  it('recusa corpo gigante', async () => {
    const res = await send({ title: 'Oi', body: 'a'.repeat(10_000), country: 'BR', turnstile_token: 'ok' });
    expect(res.status).toBe(413);
  });
});

describe('Pix, voto e denúncia', () => {
  it('Pix: devolve a chave e o copia-e-cola, sem cache', async () => {
    rpcHandler = () => ({ body: PIX_KEY });
    const res = await call(`/api/letters/${LETTER_ID}/pix`, {}, await token());
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const data = (await res.json()) as any;
    expect(data.pix_key).toBe(PIX_KEY);
    expect(data.copia_e_cola).toContain(PIX_KEY);
  });

  it('Pix sem login: 401', async () => {
    expect((await call(`/api/letters/${LETTER_ID}/pix`)).status).toBe(401);
  });

  it('voto devolve o total', async () => {
    rpcHandler = () => ({ body: 7 });
    const res = await call(`/api/letters/${LETTER_ID}/nice`, { method: 'POST' }, await token());
    expect(await res.json()).toEqual({ nice_count: 7 });
  });

  it('primeira denúncia manda e-mail ao admin; as seguintes não', async () => {
    rpcHandler = () => ({ body: true });
    await call(`/api/letters/${LETTER_ID}/report`, { method: 'POST', body: '{"reason":"golpe"}' }, await token());
    const emails = calls.filter((c) => c.url.startsWith('https://api.resend.com/'));
    expect(emails).toHaveLength(1);
    expect(emails[0].body.to).toEqual(['admin@exemplo.com']);
    expect(emails[0].body.text).toContain(`/carta/${LETTER_ID}`);

    calls = [];
    rpcHandler = () => ({ body: false });
    await call(`/api/letters/${LETTER_ID}/report`, { method: 'POST', body: '{}' }, await token());
    expect(calls.filter((c) => c.url.startsWith('https://api.resend.com/'))).toHaveLength(0);
  });
});

describe('Apagar a própria carta', () => {
  const del = async (payload: object) =>
    call(`/api/me/letters/${LETTER_ID}`, { method: 'DELETE', body: JSON.stringify(payload) }, await token());

  it('sem motivo: 400 e nada chega ao banco', async () => {
    const res = await del({ reason: '   ' });
    expect(res.status).toBe(400);
    expect(rpcCalls()).toHaveLength(0);
  });

  it('com motivo: apaga e manda o motivo ao banco', async () => {
    rpcHandler = () => ({ body: true });
    const res = await del({ reason: ' Quero escrever melhor ' });
    expect(res.status).toBe(200);
    const deleteCall = rpcCalls().find((c) => c.url.endsWith('/rpc/delete_my_letter'));
    expect(deleteCall?.body).toEqual({ p_letter: LETTER_ID, p_user: USER_ID, p_reason: 'Quero escrever melhor' });
  });

  it('carta de outra pessoa ou removida: 404', async () => {
    rpcHandler = () => ({ body: false });
    const res = await del({ reason: 'x' });
    expect(res.status).toBe(404);
  });
});

describe('Cache do mural ao escrever e apagar', () => {
  // Cache da Cloudflare de mentira, em memória.
  let store: Map<string, Response>;
  // Banco de mentira com estado: as cartas que existem agora.
  let letters: Array<Record<string, unknown>>;
  const OTHER_ID = 'b12785ad-87b9-4486-8738-d71166159922';
  const row = (id: string, city: string | null = 'Palmas') => ({
    id, title: 'Minha bicicleta', body: 'Quero uma bicicleta', font: 'caveat', continent: 'SA', country: 'BR',
    city, nickname: 'gui', nice_count: 0, has_pix: false, created_at: '2026-12-19T12:00:00Z',
  });

  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('caches', {
      default: {
        match: async (r: Request) => store.get(r.url)?.clone(),
        put: async (r: Request, res: Response) => void store.set(r.url, res.clone()),
        delete: async (r: Request) => store.delete(r.url),
      },
    });
    letters = [row(LETTER_ID), row(OTHER_ID, 'Recife')];
    rpcHandler = (fn, args) => {
      if (fn === 'list_letters') {
        return {
          body: letters.filter(
            (l) =>
              (!args.p_country || l.country === args.p_country) &&
              (!args.p_city || String(l.city).toLowerCase() === String(args.p_city).toLowerCase()),
          ),
        };
      }
      if (fn === 'get_letter') return { body: letters.filter((l) => l.id === args.p_id) };
      if (fn === 'delete_my_letter') {
        const before = letters.length;
        letters = letters.filter((l) => l.id !== args.p_letter);
        return { body: letters.length < before };
      }
      if (fn === 'create_letter') {
        letters = [{ ...row(OTHER_ID.replace('b', 'c'), args.p_city), title: args.p_title }, ...letters];
        return { body: OTHER_ID.replace('b', 'c') };
      }
      return { body: null };
    };
  });

  const ids = async (path: string) => ((await (await call(path)).json()) as Array<{ id: string }>).map((l) => l.id);
  const del = async (id: string, reason = 'quero escrever de novo') =>
    call(`/api/me/letters/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) }, await token());
  const rpcCount = (fn: string) => rpcCalls().filter((c) => c.url.endsWith(`/rpc/${fn}`)).length;

  it('segunda leitura do mural vem do cache, e o navegador não guarda cópia', async () => {
    const first = await call('/api/letters');
    await call('/api/letters');
    expect(rpcCount('list_letters')).toBe(1);
    expect(first.headers.get('Cache-Control')).toBe('no-cache');
    expect((await call('/api/letters')).headers.get('Cache-Control')).toBe('no-cache');
  });

  it('apagar tira a carta do mural na hora, mesmo com o mural em cache', async () => {
    expect(await ids('/api/letters')).toEqual([LETTER_ID, OTHER_ID]);
    expect((await call(`/api/letters/${LETTER_ID}`)).status).toBe(200);

    expect((await del(LETTER_ID)).status).toBe(200);

    expect(await ids('/api/letters')).toEqual([OTHER_ID]);
    expect((await call(`/api/letters/${LETTER_ID}`)).status).toBe(404);
    expect((await call(`/carta/${LETTER_ID}`)).status).toBe(404);
  });

  it('apagar limpa também os murais filtrados por país e cidade', async () => {
    expect(await ids('/api/letters?country=BR')).toContain(LETTER_ID);
    expect(await ids('/api/letters?city=palmas')).toEqual([LETTER_ID]);
    expect(await ids('/api/letters?country=br&city=Palmas')).toEqual([LETTER_ID]);
    await del(LETTER_ID);
    expect(await ids('/api/letters?country=BR')).toEqual([OTHER_ID]);
    expect(await ids('/api/letters?city=palmas')).toEqual([]);
    expect(await ids('/api/letters?country=br&city=Palmas')).toEqual([]);
  });

  it('apagar não mexe no cache das outras cartas', async () => {
    await call(`/api/letters/${OTHER_ID}`);
    await del(LETTER_ID);
    await call(`/api/letters/${OTHER_ID}`);
    expect(rpcCalls().filter((c) => c.url.endsWith('/rpc/get_letter') && c.body.p_id === OTHER_ID)).toHaveLength(1);
  });

  it('apagar carta que não é sua (ou já apagada): 404 e o mural continua igual', async () => {
    await call('/api/letters');
    rpcHandler = (fn, args) => (fn === 'delete_my_letter' ? { body: false } : fn === 'get_letter' ? { body: [row(args.p_id)] } : { body: [] });
    expect((await del(LETTER_ID)).status).toBe(404);
    expect(store.has('https://cartasparapapainoel.com.br/__cache/letters')).toBe(true);
  });

  it('apagar duas vezes: a segunda dá 404', async () => {
    expect((await del(LETTER_ID)).status).toBe(200);
    expect((await del(LETTER_ID)).status).toBe(404);
  });

  it('escrever uma carta faz ela aparecer no mural na hora', async () => {
    expect(await ids('/api/letters')).toHaveLength(2);
    await ids('/api/letters?country=BR');
    const res = await call(
      '/api/letters',
      { method: 'POST', body: JSON.stringify({ title: 'Nova', body: 'Oi', country: 'BR', city: 'Palmas', turnstile_token: 'ok' }) },
      await token(),
    );
    expect(res.status).toBe(201);
    expect(await ids('/api/letters')).toHaveLength(3);
    expect(await ids('/api/letters?country=BR')).toHaveLength(3);
  });
});

describe('Página /carta/<id>', () => {
  it('escreve a prévia com o texto da carta escapado', async () => {
    rpcHandler = () => ({
      body: [{ id: LETTER_ID, title: 'Meu <i>trenó</i>', body: 'Quero <b>um</b> "trenó"', font: 'caveat', country: 'BR', city: 'Palmas', nickname: 'gui', nice_count: 2 }],
    });
    const res = await call(`/carta/${LETTER_ID}`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<title>Meu &lt;i&gt;trenó&lt;/i&gt;: carta de @gui, Palmas, Brasil para o Papai Noel</title>');
    expect(html).toContain('content="Quero &lt;b&gt;um&lt;/b&gt; &quot;trenó&quot;"');
    expect(html).not.toContain('<b>um</b>');
    expect(html).toContain(`content="https://cartasparapapainoel.com.br/carta/${LETTER_ID}"`);
  });

  it('carta removida: mesma página com 404', async () => {
    rpcHandler = () => ({ body: [] });
    const res = await call(`/carta/${LETTER_ID}`);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain('<div id="root">');
  });

  it('banco fora do ar: entrega o site mesmo assim', async () => {
    rpcHandler = () => ({ status: 503, body: { message: 'upstream down' } });
    const res = await call(`/carta/${LETTER_ID}`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<div id="root">');
  });

  it('id inválido: 404 sem consultar o banco', async () => {
    expect((await call('/carta/nao-existe')).status).toBe(404);
    expect(rpcCalls()).toHaveLength(0);
  });
});

it('rota inexistente: 404', async () => {
  expect((await call('/api/nada')).status).toBe(404);
});
