// Variáveis do Worker. As marcadas como SEGREDO são cadastradas com
// `npx wrangler secret put NOME` e nunca entram no repositório.
export interface Env {
  /** Arquivos do site (pasta web/dist), servidos pela própria Cloudflare. */
  ASSETS: Fetcher;

  SUPABASE_URL: string;
  /** Chave pública do Supabase (sb_publishable_...). */
  SUPABASE_PUBLISHABLE_KEY: string;
  /** SEGREDO: chave secreta do Supabase (sb_secret_...). */
  SUPABASE_SECRET_KEY: string;

  /** SEGREDO: chave secreta do Turnstile. */
  TURNSTILE_SECRET_KEY: string;

  /** SEGREDO: chave da Resend, para o alerta de golpe. */
  RESEND_API_KEY?: string;
  /** SEGREDO: e-mail que recebe os alertas de golpe. */
  SCAM_ALERT_EMAIL?: string;
  /** Remetente do alerta, num domínio verificado na Resend. */
  ALERT_FROM_EMAIL?: string;

  /** Endereço público do site, sem barra no final. */
  SITE_URL: string;
}
