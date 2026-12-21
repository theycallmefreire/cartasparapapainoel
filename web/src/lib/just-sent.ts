import type { Letter } from './api';

// O mural fica guardado no cache da Cloudflare por até 30 segundos.
// Para quem acabou de enviar não achar que a carta "sumiu", guardamos a
// carta neste navegador por alguns minutos e o mural a mostra no topo.
const KEY = 'carta-recem-enviada';
const TTL_MS = 5 * 60 * 1000;

export function rememberSent(letter: Letter) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ letter, at: Date.now() }));
  } catch {
    /* sem armazenamento: o mural mostra a carta quando o cache vencer */
  }
}

export function recentlySent(): Letter | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const { letter, at } = JSON.parse(raw) as { letter: Letter; at: number };
    if (Date.now() - at > TTL_MS) {
      sessionStorage.removeItem(KEY);
      return null;
    }
    return letter;
  } catch {
    return null;
  }
}

export function forgetSent() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nada a fazer */
  }
}

// Cartas que esta pessoa acabou de apagar: somem do mural na hora, mesmo que
// alguma cópia antiga do mural ainda esteja em cache.
const DELETED_KEY = 'cartas-apagadas';

function readDeleted(): Record<string, number> {
  try {
    const all = JSON.parse(sessionStorage.getItem(DELETED_KEY) ?? '{}') as Record<string, number>;
    const now = Date.now();
    return Object.fromEntries(Object.entries(all).filter(([, at]) => now - at < TTL_MS));
  } catch {
    return {};
  }
}

export function rememberDeleted(id: string) {
  try {
    sessionStorage.setItem(DELETED_KEY, JSON.stringify({ ...readDeleted(), [id]: Date.now() }));
  } catch {
    /* sem armazenamento: o servidor já limpou o cache */
  }
}

export function wasDeleted(id: string): boolean {
  return id in readDeleted();
}
