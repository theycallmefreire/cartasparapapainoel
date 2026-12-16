import { useId } from 'react';
import { countryName, postmarkDate } from '../lib/places';

// Carimbo postal: cidade no arco de cima, país no de baixo, data no meio,
// e as ondas de "cancelamento" ao lado, como nos carimbos de correio.
export function Postmark({
  city,
  country,
  date,
  size = 112,
  top: topLabel,
  bottom: bottomLabel,
  dateLabel,
  className = '',
  decorative = false,
}: {
  city: string | null;
  country: string;
  date: string;
  size?: number;
  /** Textos fixos, para o carimbo grande da abertura. */
  top?: string;
  bottom?: string;
  dateLabel?: string;
  className?: string;
  decorative?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const top = (topLabel ?? city ?? countryName(country)).toUpperCase().slice(0, 18);
  const bottom = (bottomLabel ?? (city ? countryName(country) : 'POLO NORTE')).toUpperCase().slice(0, 18);
  const [dayMonth, year] = (() => {
    const full = dateLabel ?? postmarkDate(date);
    const i = full.lastIndexOf(' ');
    return [full.slice(0, i), full.slice(i + 1)];
  })();
  const label = `Carimbo: ${city ? `${city}, ` : ''}${countryName(country)}, ${dayMonth} ${year}`;

  return (
    <svg
      className={`postmark ${className}`}
      viewBox="0 0 190 120"
      width={size * 1.58}
      height={size}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : label}
      aria-hidden={decorative || undefined}
    >
      <defs>
        <path id={`${id}-top`} d="M 77 60 m -44 0 a 44 44 0 1 1 88 0" />
        <path id={`${id}-bot`} d="M 77 60 m -46 0 a 46 46 0 0 0 92 0" />
      </defs>
      <g className="postmark-ink">
        <path d="M 136 38 q 8 -6 16 0 t 16 0 t 16 0" />
        <path d="M 136 52 q 8 -6 16 0 t 16 0 t 16 0" />
        <path d="M 136 66 q 8 -6 16 0 t 16 0 t 16 0" />
        <path d="M 136 80 q 8 -6 16 0 t 16 0 t 16 0" />
        <circle cx="77" cy="60" r="57" />
        <circle cx="77" cy="60" r="34" />
        <text className="postmark-arc">
          <textPath href={`#${id}-top`} startOffset="50%" textAnchor="middle">
            {top}
          </textPath>
        </text>
        <text className="postmark-arc">
          <textPath href={`#${id}-bot`} startOffset="50%" textAnchor="middle" dominantBaseline="hanging">
            {bottom}
          </textPath>
        </text>
        <text className="postmark-date" x="77" y="58" textAnchor="middle">
          {dayMonth}
        </text>
        <text className="postmark-date" x="77" y="75" textAnchor="middle">
          {year}
        </text>
      </g>
    </svg>
  );
}
