import { CONTINENT_BY_COUNTRY } from './continents';

export const CONTINENTS: Array<{ code: string; name: string }> = [
  { code: 'SA', name: 'América do Sul' },
  { code: 'NA', name: 'América do Norte, Central e Caribe' },
  { code: 'EU', name: 'Europa' },
  { code: 'AF', name: 'África' },
  { code: 'AS', name: 'Ásia' },
  { code: 'OC', name: 'Oceania' },
  { code: 'AN', name: 'Antártida' },
];

const regionNames = (() => {
  try {
    return new Intl.DisplayNames(['pt-BR'], { type: 'region' });
  } catch {
    return null;
  }
})();

export function countryName(code: string): string {
  return regionNames?.of(code) ?? code;
}

/** Países em ordem alfabética (em português), opcionalmente de um continente. */
export function countries(continent?: string | null): Array<{ code: string; name: string }> {
  return Object.entries(CONTINENT_BY_COUNTRY)
    .filter(([, c]) => !continent || c === continent)
    .map(([code]) => ({ code, name: countryName(code) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function continentOf(country: string): string | undefined {
  return CONTINENT_BY_COUNTRY[country];
}

const MONTHS = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];

/** Data no estilo de carimbo de correio: "16 DEZ 2026" (horário de Brasília). */
export function postmarkDate(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3600 * 1000); // UTC-3
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Número pequeno e estável a partir do id (para inclinar cada folha de um jeito). */
export function hashOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(h);
}
