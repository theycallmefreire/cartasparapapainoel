// Servidor de TESTE: entrega o site montado (web/dist) e uma API de mentira,
// em memória, com as mesmas regras do Worker + banco de verdade.
// Não fala com Supabase nem Cloudflare. Usado só por `npm run test:e2e`.
//
// Rotas só para os testes:
//   POST /__test/reset  { users, letters, closed, staleList }  -> recomeça do zero
//   GET  /__test/db                                           -> estado atual
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const PORT = Number(process.env.PORT || 4317);
const FONTS = new Set(['caveat', 'kalam', 'dancing', 'maquina', 'patrick', 'natal']);
const CONTINENT = { BR: 'SA', AR: 'SA', PT: 'EU', US: 'NA', JP: 'AS', AO: 'AF' };
const CONTACT = /(https?:\/\/|www\.|\b[\w.-]+\.(com|net|org|br)\b|@[\w-]+\.\w|\d[\d\s().-]{7,}\d)/i;

let db;
let snapshot = null; // mural "em cache" (antigo), quando staleList = true

function reset(seed = {}) {
  db = {
    closed: Boolean(seed.closed),
    staleList: Boolean(seed.staleList),
    users: Object.fromEntries((seed.users ?? []).map((u) => [u.id, { can_post: true, ...u }])),
    letters: (seed.letters ?? []).map((l, i) => ({
      title: 'Querido Papai Noel',
      font: 'caveat',
      continent: CONTINENT[l.country ?? 'BR'],
      country: 'BR',
      city: null,
      status: 'published',
      nice_count: 0,
      pix_key: null,
      created_at: new Date(Date.now() - (i + 1) * 3600e3).toISOString(),
      ...l,
    })),
    reasons: [],
    seq: 0,
  };
  snapshot = db.staleList ? publicRows({}) : null;
}
reset();

const nick = (id) => db.users[id]?.nickname ?? 'anonimo';
const toPublic = (l) => ({
  id: l.id, title: l.title, body: l.body, font: l.font, continent: l.continent, country: l.country, city: l.city,
  nickname: nick(l.author_id), nice_count: l.nice_count, has_pix: Boolean(l.pix_key), created_at: l.created_at,
});
function publicRows(q) {
  return db.letters
    .filter((l) => l.status === 'published')
    .filter((l) => !q.continent || l.continent === q.continent.toUpperCase())
    .filter((l) => !q.country || l.country === q.country.toUpperCase())
    .filter((l) => !q.city || (l.city ?? '').toLowerCase() === q.city.trim().toLowerCase())
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(toPublic);
}

class Fail extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function userOf(req) {
  const token = (req.headers.authorization ?? '').replace(/^Bearer /, '');
  try {
    const sub = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sub;
    if (db.users[sub]) return sub;
  } catch {
    /* cai no 401 */
  }
  throw new Fail(401, 'UNAUTHENTICATED', 'Entre com GitHub ou Google para continuar.');
}

async function body(req) {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  return raw ? JSON.parse(raw) : {};
}

async function api(req, url) {
  const [a, b, c] = url.pathname.split('/').slice(2);
  const m = req.method;

  if (a === 'state') return { server_now: new Date().toISOString(), is_closed: db.closed, is_christmas: false };
  if (a === 'geo') return { country: 'BR', city: 'Palmas' };

  if (a === 'letters' && !b && m === 'GET') {
    if (url.searchParams.get('before_at')) return [];
    return snapshot ?? publicRows(Object.fromEntries(url.searchParams));
  }
  if (a === 'letters' && b && !c && m === 'GET') {
    const l = db.letters.find((x) => x.id === b && x.status === 'published');
    if (!l) throw new Fail(404, 'NOT_FOUND', 'Carta não encontrada.');
    return toPublic(l);
  }

  if (a === 'letters' && !b && m === 'POST') {
    const user = userOf(req);
    const input = await body(req);
    if (input.turnstile_token !== 'ok') throw new Fail(403, 'TURNSTILE', 'Confirme que você não é um robô.');
    if (db.closed) throw new Fail(403, 'CLOSED', 'As cartas fecharam em 24/12.');
    if (!db.users[user].can_post) throw new Fail(403, 'BLOCKED', 'Esta conta não pode enviar cartas.');
    if (db.letters.some((l) => l.author_id === user)) {
      throw new Fail(409, 'SEASON_LIMIT', 'Você já escreveu a sua carta deste Natal. Ela está em "Minhas cartas".');
    }
    const title = String(input.title ?? '').trim();
    const text = String(input.body ?? '').trim();
    if (!title || [...title].length > 60) throw new Fail(400, 'TITLE_LENGTH', 'O título precisa ter entre 1 e 60 caracteres.');
    if (!text || [...text].length > 500) throw new Fail(400, 'BODY_LENGTH', 'A carta precisa ter entre 1 e 500 caracteres.');
    if (CONTACT.test(title) || CONTACT.test(text)) {
      throw new Fail(400, 'CONTACT_INFO', 'Não coloque links, e-mails ou telefones na carta nem no título.');
    }
    const id = `e2e00000-0000-4000-8000-${String(++db.seq).padStart(12, '0')}`;
    db.letters.push({
      id, author_id: user, title, body: text, font: FONTS.has(input.font) ? input.font : 'caveat',
      country: input.country, continent: CONTINENT[input.country] ?? 'SA', city: input.city?.trim() || null,
      status: 'published', nice_count: 0, pix_key: input.pix_key || null, created_at: new Date().toISOString(),
    });
    return [201, { id }];
  }

  if (a === 'letters' && c === 'nice' && m === 'POST') {
    userOf(req);
    const l = db.letters.find((x) => x.id === b);
    l.nice_count += 1;
    return { nice_count: l.nice_count };
  }

  if (a === 'me' && !b) {
    const u = db.users[userOf(req)];
    return { nickname: u.nickname ?? null, can_post: u.can_post };
  }
  if (a === 'me' && b === 'letters' && !c && m === 'GET') {
    const user = userOf(req);
    return db.letters
      .filter((l) => l.author_id === user)
      .map(({ id, title, body: t, font, city, country, status, nice_count, created_at }) => ({
        id, title, body: t, font, city, country, status, nice_count, created_at,
      }));
  }
  if (a === 'me' && b === 'letters' && c && m === 'DELETE') {
    const user = userOf(req);
    const reason = String((await body(req)).reason ?? '').trim();
    if (!reason) throw new Fail(400, 'REASON_LENGTH', 'Conte por que você quer apagar a carta.');
    const i = db.letters.findIndex((l) => l.id === c && l.author_id === user && l.status !== 'removed');
    if (i < 0) throw new Fail(404, 'NOT_FOUND', 'Carta não encontrada.');
    db.letters.splice(i, 1);
    db.reasons.push({ user_id: user, reason });
    return { ok: true };
  }

  throw new Fail(404, 'NO_ROUTE', 'Endereço não encontrado.');
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png' };

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const send = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      if (url.pathname === '/__test/reset') return send(200, (reset(await body(req)), { ok: true }));
      if (url.pathname === '/__test/db') return send(200, db);
      if (url.pathname.startsWith('/api/')) {
        const out = await api(req, url);
        return Array.isArray(out) && typeof out[0] === 'number' ? send(out[0], out[1]) : send(200, out);
      }
      let file = path.join(DIST, url.pathname);
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(DIST, 'index.html');
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
      res.end(fs.readFileSync(file));
    } catch (e) {
      if (e instanceof Fail) return send(e.status, { error: e.code, message: e.message });
      console.error(e);
      send(500, { error: 'ERROR', message: 'Erro no servidor de teste.' });
    }
  })
  .listen(PORT, () => console.log(`servidor de teste em http://localhost:${PORT}`));
