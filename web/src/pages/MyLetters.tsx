import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { PageTitle } from '../components/Layout';
import { Postmark } from '../components/Postmark';
import { ApiError, api, type MyLetter } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CONTACT_EMAIL } from '../lib/config';
import { niceLine, santaReply } from '../lib/santa';

export function MyLetters() {
  const { session, ready, askLogin, site } = useApp();
  const [letters, setLetters] = useState<MyLetter[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!session) return;
    api
      .myLetters()
      .then(setLetters)
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Não deu para carregar suas cartas.'));
  }, [session]);

  if (!ready) return <p className="loading page-message">Carregando…</p>;
  if (!session) {
    return (
      <section className="page-message">
        <PageTitle title="Minhas cartas" />
        <h1>Minhas cartas</h1>
        <p>Entre para ver as cartas que você escreveu.</p>
        <button type="button" className="button button-red" onClick={() => askLogin('/minhas-cartas')}>
          Entrar
        </button>
      </section>
    );
  }

  const remove = async (id: string) => {
    if (!confirm('Apagar esta carta? Não dá para desfazer.')) return;
    try {
      await api.deleteLetter(id);
      setLetters((ls) => ls?.filter((l) => l.id !== id) ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não deu para apagar.');
    }
  };

  return (
    <section className="mine">
      <PageTitle title="Minhas cartas" />
      <h1>Minhas cartas</h1>
      {error && <p className="error">{error}</p>}
      {letters === null && !error && <p className="loading">Procurando suas cartas…</p>}
      {letters?.length === 0 && (
        <div className="empty">
          <p>Você ainda não escreveu nenhuma carta.</p>
          {!site?.is_closed && (
            <Link href="/escrever" className="button button-red">
              Escrever minha carta
            </Link>
          )}
        </div>
      )}

      <ul className="mine-list">
        {letters?.map((l) => (
          <li key={l.id} className="paper">
            <div className="paper-mark">
              <Postmark city={l.city} country={l.country} date={l.created_at} size={72} />
            </div>
            <p className="handwriting">{l.body}</p>

            {l.status === 'removed' && (
              <p className="warning">
                Esta carta foi removida por violar as regras do site, e esta conta não pode enviar novas cartas. Se acha
                que foi um engano, escreva para {CONTACT_EMAIL}.
              </p>
            )}
            {l.status === 'hidden' && <p className="warning">Esta carta está em revisão e não aparece no mural por enquanto.</p>}

            {l.status === 'published' && site?.is_christmas && (
              <div className="santa-reply">
                <h2>Resposta do Papai Noel</h2>
                <p className="handwriting">{santaReply(l.id)}</p>
                <p className="muted">{niceLine(l.nice_count)}</p>
              </div>
            )}

            <div className="letter-footer">
              {l.status === 'published' && <Link href={`/carta/${l.id}`}>Abrir carta</Link>}
              <span className="muted">{l.nice_count.toLocaleString('pt-BR')} bonzinho(s)</span>
              <button type="button" className="text-button quiet" onClick={() => void remove(l.id)}>
                Apagar
              </button>
            </div>
          </li>
        ))}
      </ul>
      <p className="fine">Para apagar sua conta e todos os dados, escreva para {CONTACT_EMAIL}.</p>
    </section>
  );
}
