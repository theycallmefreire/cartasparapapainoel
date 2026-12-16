import type { Env } from './env';

/**
 * Avisa o admin por e-mail (Resend) que uma carta foi denunciada.
 * Só roda na PRIMEIRA denúncia de cada carta (o banco decide), para não gastar
 * a cota gratuita de 100 e-mails por dia.
 */
export async function sendScamAlert(env: Env, letterId: string, reason: string): Promise<void> {
  if (!env.RESEND_API_KEY || !env.SCAM_ALERT_EMAIL || !env.ALERT_FROM_EMAIL) {
    console.warn('denúncia recebida, mas o e-mail de alerta não está configurado', letterId);
    return;
  }
  const link = `${env.SITE_URL}/carta/${letterId}`;
  const text = [
    `Uma carta foi denunciada (${reason}).`,
    '',
    `Carta: ${link}`,
    `Id: ${letterId}`,
    '',
    'Para decidir, no SQL Editor do Supabase:',
    `  Golpe confirmado:   select public.confirm_scam('${letterId}');`,
    `  Não era golpe:      select public.dismiss_reports('${letterId}');`,
  ].join('\n');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: env.ALERT_FROM_EMAIL,
      to: [env.SCAM_ALERT_EMAIL],
      subject: `Denúncia (${reason}): carta ${letterId.slice(0, 8)}`,
      text,
    }),
  });
  if (!res.ok) console.error('Resend recusou o alerta', res.status, (await res.text()).slice(0, 300));
}
