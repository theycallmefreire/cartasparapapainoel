// As letras que a pessoa pode escolher para a carta.
// O id é o que vai para o banco (coluna letters.font); a aparência de cada
// uma fica em styles.css, nas classes .font-<id>.
export const FONTS = [
  { id: 'caveat', label: 'Caneta' },
  { id: 'kalam', label: 'Lápis' },
  { id: 'dancing', label: 'Caligrafia' },
  { id: 'maquina', label: 'Máquina' },
  { id: 'patrick', label: 'Letra de forma' },
  { id: 'natal', label: 'Natalina' },
] as const;

export type FontId = (typeof FONTS)[number]['id'];

export function fontClass(id: string | null | undefined): string {
  return `font-${FONTS.some((f) => f.id === id) ? id : 'caveat'}`;
}
