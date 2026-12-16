// Monta o "Pix copia e cola" (BR Code estático, padrão EMV do Banco Central)
// a partir de uma chave aleatória. O site desenha o QR Code a partir desse texto.
// Sem valor fixo: quem paga escolhe quanto. O app do banco de quem paga mostra
// o nome verdadeiro do dono da chave, consultado no próprio sistema do Pix.

function field(id: string, value: string): string {
  if (value.length > 99) throw new Error(`campo ${id} grande demais`);
  return id + String(value.length).padStart(2, '0') + value;
}

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), exigido pelo padrão. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export function pixCopiaECola(key: string): string {
  const body =
    field('00', '01') + // versão do formato
    field('26', field('00', 'br.gov.bcb.pix') + field('01', key.toLowerCase())) +
    field('52', '0000') + // categoria: não informada
    field('53', '986') + // moeda: real
    field('58', 'BR') +
    field('59', 'CARTAS PAPAI NOEL') + // obrigatório; o banco mostra o nome real do dono da chave
    field('60', 'BRASIL') +
    field('62', field('05', '***')) + // sem identificador de cobrança
    '6304'; // o CRC vem logo depois, calculado sobre tudo antes dele
  return body + crc16(body);
}
