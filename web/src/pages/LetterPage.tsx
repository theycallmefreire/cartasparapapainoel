import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { ReportDialog, ShareButtons } from '../components/Dialogs';
import { PageTitle } from '../components/Layout';
import { NiceButton } from '../components/LetterCard';
import { Postmark } from '../components/Postmark';
import { ApiError, api, type Letter } from '../lib/api';
import { useApp } from '../lib/app-context';
import { countryName } from '../lib/places';
import { niceLine, santaReply } from '../lib/santa';
import { useLetterActions } from '../lib/use-actions';
import { NotFound } from './NotFound';

export function LetterPage({ id }: { id: string }) {
  const search = useSearch();
  const [, navigate] = useLocation();
  const { site, session, profile, askLogin } = useApp();
  const [letter, setLetter] = useState<Letter | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [isMine, setIsMine] = useState(false);

  useEffect(() => {
    let stop = false;
    setLetter(null);
    setMissing(false);
    api
      .letter(id)
      .then((l) => !stop && setLetter(l))
      .catch((err) => {
        if (stop) return;
        if (err instanceof ApiError && err.status === 404) setMissing(true);
        else setError(err instanceof ApiError ? err.message : 'Não deu para abrir a carta.');
      });
    return () => {
      stop = true;
    };
  }, [id]);

  // A carta é da pessoa logada? (para mostrar a resposta do Papai Noel)
  useEffect(() => {
    if (!session) return setIsMine(false);
    api
      .myLetters()
      .then((mine) => setIsMine(mine.some((m) => m.id === id)))
      .catch(() => setIsMine(false));
  }, [session, id]);

  const setCount = useCallback((_: string, count: number) => setLetter((l) => (l ? { ...l, nice_count: count } : l)), []);
  const actions = useLetterActions(setCount);

  // Volta do login com ?acao=bonzinho ou ?acao=pix: faz a ação uma vez.
  const params = new URLSearchParams(search);
  const pending = params.get('acao');
  const handled = useRef(false);
  useEffect(() => {
    if (!pending || handled.current || !letter || !session || !profile?.nickname) return;
    handled.current = true;
    navigate(`/carta/${id}`, { replace: true });
    if (pending === 'bonzinho') void actions.nice(letter);
    if (pending === 'pix' && letter.has_pix) actions.pix(letter);
  }, [pending, letter, session, profile?.nickname, id, navigate, actions]);

  if (missing) return <NotFound what="carta" />;
  if (error) return <p className="error page-message">{error}</p>;
  if (!letter) return <p className="loading page-message">Abrindo a carta…</p>;

  const justSent = params.get('enviada') === '1';
  const closed = Boolean(site?.is_closed);
  const place = [letter.city, countryName(letter.country)].filter(Boolean).join(', ');

  return (
    <article className="letter-page">
      <PageTitle title={`Carta de @${letter.nickname}`} />
      {justSent && (
        <div className="sent-note" role="status">
          <h2>Sua carta foi enviada</h2>
          <p>Ela já está no mural. Compartilhe para mais gente escrever a sua.</p>
          <ShareButtons letterId={letter.id} nickname={letter.nickname} />
        </div>
      )}

      <div className="paper">
        <div className="paper-mark">
          <Postmark city={letter.city} country={letter.country} date={letter.created_at} size={96} />
        </div>
        <p className="handwriting letter-body">{letter.body}</p>
        <p className="signature">
          @{letter.nickname}
          {place && <span className="muted">, {place}</span>}
        </p>
      </div>

      {isMine && site?.is_christmas && (
        <section className="santa-reply" aria-labelledby="resposta">
          <h2 id="resposta">Resposta do Papai Noel</h2>
          <p className="handwriting">{santaReply(letter.id)}</p>
          <p className="muted">{niceLine(letter.nice_count)}</p>
        </section>
      )}

      <div className="letter-actions">
        <NiceButton
          count={letter.nice_count}
          voted={actions.voted.has(letter.id)}
          disabled={closed || isMine}
          onClick={() => void actions.nice(letter)}
        />
        {letter.has_pix && (
          <button type="button" className="button button-blue" onClick={() => actions.pix(letter)}>
            Ajudar com Pix
          </button>
        )}
      </div>

      {!justSent && (
        <div className="letter-share">
          <h2>Compartilhar esta carta</h2>
          <ShareButtons letterId={letter.id} nickname={letter.nickname} />
        </div>
      )}

      <p className="letter-footer">
        <Link href="/">Voltar ao mural</Link>
        {!isMine && !closed && (
          <button
            type="button"
            className="text-button quiet"
            onClick={() => (session ? setReporting(true) : askLogin(`/carta/${letter.id}`))}
          >
            Denunciar
          </button>
        )}
      </p>

      <ReportDialog letterId={reporting ? letter.id : null} onClose={() => setReporting(false)} />
      {actions.dialogs}
    </article>
  );
}
