import type { Env } from './env';
import { HttpError } from './http';

// Erros que as funções do banco levantam (raise exception 'CODIGO')
// e a mensagem que a tela mostra para cada um.
const DB_ERRORS: Record<string, [number, string]> = {
  CLOSED: [403, 'O prazo terminou: as cartas fecharam em 24/12 às 23:59 (horário de Brasília).'],
  NO_PROFILE: [409, 'Escolha um apelido antes de continuar.'],
  BLOCKED: [403, 'Esta conta não pode mais enviar cartas.'],
  BODY_LENGTH: [400, 'A carta precisa ter entre 1 e 500 caracteres.'],
  CONTACT_INFO: [400, 'Não coloque links, e-mails ou telefones na carta nem no título.'],
  COOLDOWN: [429, 'Espere um minuto antes de enviar outra carta.'],
  DAILY_LIMIT: [429, 'Você chegou ao limite de hoje. Volte amanhã!'],
  SEASON_LIMIT: [409, 'Você já escreveu a sua carta deste Natal. Ela está em "Minhas cartas".'],
  REASON_LENGTH: [400, 'O motivo precisa ter entre 1 e 500 caracteres.'],
  TITLE_LENGTH: [400, 'O título precisa ter entre 1 e 60 caracteres.'],
  FONT_INVALID: [400, 'Escolha uma das letras da lista.'],
  PIX_NOT_RANDOM_KEY: [400, 'Use uma chave Pix aleatória (não use CPF, celular ou e-mail).'],
  NOT_FOUND: [404, 'Carta não encontrada.'],
  OWN_LETTER: [400, 'Isso não vale para a sua própria carta.'],
  RATE_LIMIT: [429, 'Muitas consultas seguidas. Tente de novo daqui a pouco.'],
  NICKNAME_TAKEN: [409, 'Esse apelido já está em uso.'],
  NICKNAME_INVALID: [400, 'Use de 3 a 24 letras, números, _ ou - (sem espaços).'],
};

/**
 * Chama uma função do banco pela API REST do Supabase.
 * A chave secreta vai só no cabeçalho `apikey` (as chaves novas não são
 * JWT e são recusadas no `Authorization`).
 */
export async function rpc<T>(env: Env, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: {
        apikey: env.SUPABASE_SECRET_KEY,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(args),
    });
  } catch (e) {
    console.error(`rpc ${fn}: sem conexão com o banco`, e);
    throw new HttpError(502, 'UPSTREAM', 'Não deu para falar com o banco agora. Tente de novo.');
  }
  const text = await res.text();
  if (!res.ok) {
    let message = '';
    try {
      message = String(JSON.parse(text).message ?? '');
    } catch {
      /* resposta não era JSON */
    }
    const known = DB_ERRORS[message];
    if (known) throw new HttpError(known[0], message, known[1]);
    console.error(`rpc ${fn} falhou`, res.status, text.slice(0, 500));
    throw new HttpError(502, 'UPSTREAM', 'Não deu para falar com o banco agora. Tente de novo.');
  }
  return (text ? JSON.parse(text) : null) as T;
}
