// Valores PÚBLICOS do site. Podem ser trocados por variáveis no arquivo
// web/.env.local (veja .env.example na raiz), mas funcionam sem ele.

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL ?? 'https://uuqdeziesinqmoruqoas.supabase.co';

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_SmP09ZbPPU85Sa6ZGtRY4g_CQazSMt8';

/** Chave de TESTE oficial da Cloudflare (sempre passa). Em produção, use a sua. */
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? '1x00000000000000000000AA';

export const CONTACT_EMAIL = 'cartasparapapainoel-suporte@googlegroups.com';
export const REPO_URL = 'https://github.com/theycallmefreire/cartasparapapainoel';

/** Datas no horário de Brasília. A trava de verdade fica no banco. */
export const CLOSES_LABEL = '24 de dezembro, às 23:59 (horário de Brasília)';
