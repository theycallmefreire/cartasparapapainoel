import { useEffect, useState } from 'react';
import { useApp } from '../lib/app-context';
import { CHRISTMAS_AT } from '../lib/config';

// Contagem regressiva até 25/12 00:00 (Brasília), pelo relógio do servidor:
// mudar a hora do aparelho não adianta o Natal.
function useRemaining(): number | null {
  const { site, clockOffset } = useApp();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!site || site.is_christmas) return null;
  return Math.max(0, CHRISTMAS_AT - (now + clockOffset));
}

function split(ms: number) {
  const s = Math.floor(ms / 1000);
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

const pad = (n: number) => String(n).padStart(2, '0');
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Painel grande, para a abertura do mural. */
export function Countdown() {
  const left = useRemaining();
  if (left === null) return null;
  const t = split(left);
  const units = [
    { value: String(t.d), label: t.d === 1 ? 'dia' : 'dias' },
    { value: pad(t.h), label: 'horas' },
    { value: pad(t.m), label: 'min' },
    { value: pad(t.s), label: 'seg' },
  ];
  return (
    <div
      className="countdown"
      role="timer"
      aria-label={`Faltam ${plural(t.d, 'dia', 'dias')}, ${plural(t.h, 'hora', 'horas')} e ${plural(t.m, 'minuto', 'minutos')} para o Natal`}
    >
      <p className="countdown-label" aria-hidden="true">
        Faltam para o Natal
      </p>
      <div className="countdown-units" aria-hidden="true">
        {units.map((u) => (
          <span key={u.label} className="countdown-unit">
            <span className="countdown-value">{u.value}</span>
            <span className="countdown-name">{u.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** Frase curta, para usar dentro de um texto: "5 dias e 10 horas". */
export function CountdownText() {
  const left = useRemaining();
  if (left === null) return null;
  const t = split(left);
  if (t.d > 0) return <>{`${plural(t.d, 'dia', 'dias')} e ${plural(t.h, 'hora', 'horas')}`}</>;
  if (t.h > 0) return <>{`${plural(t.h, 'hora', 'horas')} e ${plural(t.m, 'minuto', 'minutos')}`}</>;
  return <>{plural(Math.max(t.m, 1), 'minuto', 'minutos')}</>;
}
