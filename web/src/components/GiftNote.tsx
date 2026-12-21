import { CountdownText } from './Countdown';

/** Aviso do presente de 25/12, com a contagem regressiva. */
export function GiftNote({ sent = false }: { sent?: boolean }) {
  return (
    <aside className="gift-note">
      <svg className="gift-icon" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
        <rect x="8" y="22" width="32" height="20" rx="1.5" fill="var(--red)" />
        <rect x="5" y="15" width="38" height="8" rx="1.5" fill="var(--red-deep)" />
        <rect x="21.5" y="15" width="5" height="27" fill="var(--paper)" />
        <path d="M24 15C18 5 8 7 12.5 13c1.6 2 6.5 2 11.5 2z" fill="var(--pine)" />
        <path d="M24 15c6-10 16-8 11.5-2-1.6 2-6.5 2-11.5 2z" fill="var(--pine)" />
        <circle cx="24" cy="14.5" r="2.6" fill="var(--pine)" />
      </svg>
      <div>
        <p className="gift-title">Dia 25 tem presente</p>
        <p>
          {sent
            ? 'Na manhã de Natal o Papai Noel responde a sua carta. Volte aqui com a mesma conta para abrir a surpresa.'
            : 'Na manhã de Natal o Papai Noel responde cada carta. Depois de enviar, volte aqui com a mesma conta para abrir a surpresa.'}{' '}
          Faltam <CountdownText />.
        </p>
      </div>
    </aside>
  );
}
