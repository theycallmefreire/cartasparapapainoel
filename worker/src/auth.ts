import { createRemoteJWKSet, errors, jwtVerify } from 'jose';
import type { Env } from './env';
import { HttpError } from './http';

// O navegador manda o token de login (JWT) que o Supabase Auth entregou.
// Aqui conferimos a assinatura com as chaves públicas do projeto (JWKS):
// assim não precisa perguntar ao Supabase a cada requisição.
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksFor = '';

const NOT_LOGGED = () => new HttpError(401, 'UNAUTHENTICATED', 'Entre com GitHub ou Google para continuar.');
const EXPIRED = () => new HttpError(401, 'UNAUTHENTICATED', 'Sua sessão expirou. Entre de novo.');

/** Devolve o id do usuário logado ou responde 401. */
export async function requireUser(req: Request, env: Env): Promise<string> {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '');
  if (!match) throw NOT_LOGGED();
  const token = match[1];

  const url = `${env.SUPABASE_URL}/auth/v1/.well-known/jwks.json`;
  if (!jwks || jwksFor !== url) {
    jwks = createRemoteJWKSet(new URL(url));
    jwksFor = url;
  }

  try {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: `${env.SUPABASE_URL}/auth/v1`,
      audience: 'authenticated',
    });
    if (typeof payload.sub !== 'string' || !payload.sub) throw EXPIRED();
    return payload.sub;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    // Projeto ainda com a chave de assinatura antiga (HS256): não há chave
    // pública para conferir, então pergunta ao próprio Supabase.
    if (e instanceof errors.JWKSNoMatchingKey || e instanceof errors.JOSENotSupported) {
      return userFromAuthServer(token, env);
    }
    throw EXPIRED();
  }
}

async function userFromAuthServer(token: string, env: Env): Promise<string> {
  const res = await fetch(`${env.SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: env.SUPABASE_PUBLISHABLE_KEY, Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw EXPIRED();
  const user = (await res.json()) as { id?: unknown };
  if (typeof user.id !== 'string') throw EXPIRED();
  return user.id;
}

/** Só para os testes: esquece as chaves baixadas. */
export function _resetJwksCache(): void {
  jwks = null;
  jwksFor = '';
}
