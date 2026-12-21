// Valores PÚBLICOS do site. Podem ser trocados por variáveis no arquivo
// web/.env.local (veja .env.example na raiz), mas funcionam sem ele.

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://uuqdeziesinqmoruqoas.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_SmP09ZbPPU85Sa6ZGtRY4g_CQazSMt8';

/** Site Key do Turnstile (pública). Para testar com a chave de teste da Cloudflare, use 1x00000000000000000000AA. */
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '0x4AAAAAAG3HF0HeXfXUuSz3';

export const CONTACT_EMAIL = 'cartasparapapainoel-suporte@googlegroups.com';
export const REPO_OWNER = 'theycallmefreire';
export const REPO_URL = `https://github.com/${REPO_OWNER}/cartasparapapainoel`;

/** Datas no horário de Brasília. A trava de verdade fica no banco. */
export const CLOSES_LABEL = '24 de dezembro, às 23:59 (horário de Brasília)';

/** Meia-noite de 25/12 em Brasília: fim da contagem regressiva. */
export const CHRISTMAS_AT = Date.parse('2026-12-25T00:00:00-03:00');
