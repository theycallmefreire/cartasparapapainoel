import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { DeleteLetterDialog, ReportDialog, ShareButtons } from '../components/Dialogs';
import { PageTitle } from '../components/Layout';
import { GiftNote } from '../components/GiftNote';
import { NiceButton } from '../components/LetterCard';
import { Postmark } from '../components/Postmark';
import { ApiError, api, type Letter } from '../lib/api';
import { useApp } from '../lib/app-context';
import { fontClass } from '../lib/fonts';
import { forgetSent, rememberSent, wasDeleted } from '../lib/just-sent';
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
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let stop = false;
    setLetter(null);
    setMissing(false);
    if (wasDeleted(id)) {
      setMissing(true);
      return;
    }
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
  const { mine } = useApp();
  const isMine = Boolean(mine?.some((m) => m.id === id));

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

  // Acabou de enviar: guarda a carta para o mural mostrá-la mesmo antes do cache renovar.
  const sentParam = params.get('enviada') === '1';
  useEffect(() => {
    if (sentParam && letter) rememberSent(letter);
  }, [sentParam, letter]);

  if (missing) {
    forgetSent();
    return <NotFound what="carta" />;
  }
  if (error) return <p className="error page-message">{error}</p>;
  if (!letter) return <p className="loading page-message">Abrindo a carta…</p>;

  const justSent = params.get('enviada') === '1';
  const closed = Boolean(site?.is_closed);
  const place = [letter.city, countryName(letter.country)].filter(Boolean).join(', ');

  return (
    <article className="letter-page">
      <PageTitle title={`${letter.title}: carta de @${letter.nickname}`} />
      {justSent && (
        <div className="sent-note" role="status">
          <button
            type="button"
            className="close-x"
            aria-label="Fechar aviso"
            onClick={() => navigate(`/carta/${letter.id}`, { replace: true })}
          >
            <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true">
              <path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </button>
          <h2>Sua carta foi enviada</h2>
          <p>Ela já está no mural. Compartilhe para mais gente escrever a sua.</p>
          <ShareButtons letterId={letter.id} nickname={letter.nickname} />
        </div>
      )}
      {isMine && !site?.is_christmas && <GiftNote sent />}

      <div className={`paper ${fontClass(letter.font)}`}>
        <div className="paper-mark">
          <Postmark city={letter.city} country={letter.country} date={letter.created_at} size={96} />
        </div>
        <h1 className="letter-title">{letter.title}</h1>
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
        {isMine && (
          <button type="button" className="text-button quiet" onClick={() => setDeleting(true)}>
            Apagar minha carta
          </button>
        )}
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
      <DeleteLetterDialog letterId={deleting ? letter.id : null} onClose={() => setDeleting(false)} />
      {actions.dialogs}
    </article>
  );
}
