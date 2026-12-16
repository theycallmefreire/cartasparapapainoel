import type { Env } from './env';
import { HttpError } from './http';

const FAILED = () => new HttpError(403, 'TURNSTILE', 'Confirme que você não é um robô e tente de novo.');

/**
 * Confere com a Cloudflare o token que o widget Turnstile gerou no navegador.
 * Cada token vale uma vez só: um robô não consegue reaproveitar.
 */
export async function verifyTurnstile(token: unknown, ip: string | null, env: Env): Promise<void> {
  if (typeof token !== 'string' || !token || token.length > 2048) throw FAILED();
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);

  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  const data = (await res.json().catch(() => ({}))) as { success?: boolean };
  if (data.success !== true) throw FAILED();
}
