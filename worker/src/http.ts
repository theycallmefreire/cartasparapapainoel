/** Erro que vira uma resposta HTTP com mensagem em português para a tela. */
export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

export function errorResponse(e: HttpError): Response {
  return json({ error: e.code, message: e.message }, e.status);
}

/** Lê o corpo JSON recusando corpos grandes (uma carta cabe folgado em 8 KB). */
export async function readJson(req: Request, maxBytes = 8192): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (new TextEncoder().encode(text).length > maxBytes) {
    throw new HttpError(413, 'TOO_LARGE', 'Conteúdo grande demais.');
  }
  try {
    const data = JSON.parse(text || '{}');
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
  } catch {
    /* cai no erro abaixo */
  }
  throw new HttpError(400, 'BAD_JSON', 'Requisição inválida.');
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === 'string' && UUID_RE.test(s);

/** Texto opcional: devolve null se vazio, recusa se passar do tamanho. */
export function optionalText(v: unknown, max: number, field: string): string | null {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') throw new HttpError(400, 'BAD_INPUT', `Campo inválido: ${field}.`);
  const t = v.trim();
  if (!t) return null;
  if (t.length > max) throw new HttpError(400, 'BAD_INPUT', `Campo grande demais: ${field}.`);
  return t;
}
