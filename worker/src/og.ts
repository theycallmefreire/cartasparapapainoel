// Prévia da carta nas redes sociais (WhatsApp, X, Facebook, Telegram).
// Essas redes leem as tags <meta property="og:..."> do HTML sem rodar
// JavaScript, então o Worker escreve as tags antes de entregar a página.

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function excerpt(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  return flat.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

export function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(['pt-BR'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

export interface PageMeta {
  title: string;
  description: string;
  url: string;
  image: string;
}

/**
 * Troca o <title> e as tags padrão (marcadas com data-og-default no
 * index.html) pelas tags desta carta. Todo texto passa por escapeHtml:
 * o conteúdo da carta foi escrito por um visitante.
 */
export function injectMeta(html: string, meta: PageMeta): string {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const u = escapeHtml(meta.url);
  const i = escapeHtml(meta.image);
  const tags =
    `<meta name="description" content="${d}">` +
    `<meta property="og:type" content="article">` +
    `<meta property="og:site_name" content="Cartas para o Papai Noel">` +
    `<meta property="og:title" content="${t}">` +
    `<meta property="og:description" content="${d}">` +
    `<meta property="og:url" content="${u}">` +
    `<meta property="og:image" content="${i}">` +
    `<meta property="og:image:width" content="1200">` +
    `<meta property="og:image:height" content="630">` +
    `<meta name="twitter:card" content="summary_large_image">` +
    `<link rel="canonical" href="${u}">`;

  return html
    .replace(/<meta[^>]*data-og-default[^>]*>\s*/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(/<\/head>/i, `${tags}</head>`);
}
