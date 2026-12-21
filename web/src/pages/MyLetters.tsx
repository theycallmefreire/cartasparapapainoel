import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { DeleteLetterDialog } from '../components/Dialogs';
import { PageTitle } from '../components/Layout';
import { Postmark } from '../components/Postmark';
import type { MyLetter } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CONTACT_EMAIL } from '../lib/config';
import { fontClass } from '../lib/fonts';
import { niceLine, santaReply } from '../lib/santa';

export function MyLetters() {
  const { session, ready, askLogin, site, mine, refreshMine } = useApp();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A lista vem do mesmo lugar que o resto do site usa (cabeçalho, "escrever"),
  // então some daqui assim que uma carta é apagada.
  const letters: MyLetter[] | null = mine;

  useEffect(() => {
    if (!session) return;
    refreshMine().catch(() => setError('Não deu para carregar suas cartas.'));
  }, [session, refreshMine]);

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
          <li key={l.id} className={`paper ${fontClass(l.font)}`}>
            <div className="paper-mark">
              <Postmark city={l.city} country={l.country} date={l.created_at} size={72} />
            </div>
            <h2 className="letter-title">{l.title}</h2>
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
              {l.status !== 'removed' && (
                <button type="button" className="text-button quiet" onClick={() => setDeleting(l.id)}>
                  Apagar carta
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      <DeleteLetterDialog letterId={deleting} onClose={() => setDeleting(null)} />
      <p className="fine">Para apagar sua conta e todos os dados, escreva para {CONTACT_EMAIL}.</p>
    </section>
  );
}
