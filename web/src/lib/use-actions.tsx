import { useCallback, useState } from 'react';
import { PixDialog } from '../components/Dialogs';
import { ApiError, api, type Letter } from './api';
import { useApp } from './app-context';

const VOTES_KEY = 'bonzinhos';

function loadVotes(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(VOTES_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

/**
 * Ações de uma carta: "foi bonzinho" e "ajudar com Pix".
 * Sem login, abre a janela de login; depois do login a pessoa volta para a
 * página da carta com ?acao=bonzinho ou ?acao=pix e a ação acontece sozinha.
 */
export function useLetterActions(onCountChange: (id: string, count: number) => void) {
  const { session, profile, askLogin } = useApp();
  const [voted, setVoted] = useState<Set<string>>(loadVotes);
  const [pixLetter, setPixLetter] = useState<Letter | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const nice = useCallback(
    async (letter: Letter) => {
      if (!session) return askLogin(`/carta/${letter.id}?acao=bonzinho`);
      if (!profile?.nickname) return; // a janela de apelido já está aberta
      try {
        const { nice_count } = await api.nice(letter.id);
        onCountChange(letter.id, nice_count);
        setVoted((prev) => {
          const next = new Set(prev).add(letter.id);
          try {
            localStorage.setItem(VOTES_KEY, JSON.stringify([...next].slice(-500)));
          } catch {
            /* sem armazenamento: só não lembra depois */
          }
          return next;
        });
      } catch (err) {
        setMessage(err instanceof ApiError ? err.message : 'Não deu para marcar agora.');
      }
    },
    [session, profile?.nickname, askLogin, onCountChange],
  );

  const pix = useCallback(
    (letter: Letter) => {
      if (!session) return askLogin(`/carta/${letter.id}?acao=pix`);
      setPixLetter(letter);
    },
    [session, askLogin],
  );

  const dialogs = (
    <>
      <PixDialog letterId={pixLetter?.id ?? null} nickname={pixLetter?.nickname ?? ''} onClose={() => setPixLetter(null)} />
      {message && (
        <div className="toast" role="status" onAnimationEnd={() => setMessage(null)}>
          {message}
        </div>
      )}
    </>
  );

  return { voted, nice, pix, dialogs };
}
