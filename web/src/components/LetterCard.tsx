import { Link } from 'wouter';
import type { Letter } from '../lib/api';
import { hashOf } from '../lib/places';
import { Postmark } from './Postmark';

// Uma folha no mural: carimbo, começo da carta, assinatura e as ações.
export function LetterCard({
  letter,
  onNice,
  onPix,
  closed,
  voted,
}: {
  letter: Letter;
  onNice: (l: Letter) => void;
  onPix: (l: Letter) => void;
  closed: boolean;
  voted: boolean;
}) {
  const tilt = ((hashOf(letter.id) % 7) - 3) * 0.35; // de -1,05° a +1,05°
  return (
    <article className="letter-card" style={{ ['--tilt' as string]: `${tilt}deg` }}>
      <div className="letter-card-mark">
        <Postmark city={letter.city} country={letter.country} date={letter.created_at} size={78} />
      </div>
      <Link href={`/carta/${letter.id}`} className="letter-card-body">
        <p className="handwriting clamp">{letter.body}</p>
        <span className="signature">@{letter.nickname}</span>
      </Link>
      <div className="letter-card-actions">
        <NiceButton count={letter.nice_count} voted={voted} disabled={closed} onClick={() => onNice(letter)} />
        {letter.has_pix && (
          <button type="button" className="text-button" onClick={() => onPix(letter)}>
            Ajudar com Pix
          </button>
        )}
      </div>
    </article>
  );
}

export function NiceButton({
  count,
  voted,
  disabled,
  onClick,
}: {
  count: number;
  voted: boolean;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`nice-button${voted ? ' is-voted' : ''}`}
      onClick={onClick}
      disabled={disabled || voted}
      aria-pressed={voted}
      title={disabled ? 'A votação fechou em 24/12' : voted ? 'Você já marcou' : 'Marcar que foi bonzinho este ano'}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          d="M12 2l2.6 6.3 6.8.5-5.2 4.4 1.6 6.6L12 16.3 6.2 19.8l1.6-6.6L2.6 8.8l6.8-.5z"
          fill={voted ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <span>{voted ? 'Bonzinho' : 'Foi bonzinho'}</span>
      <span className="nice-count">{count.toLocaleString('pt-BR')}</span>
    </button>
  );
}
