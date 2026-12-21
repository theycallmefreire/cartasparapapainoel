import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Countdown } from '../components/Countdown';
import { LetterCard } from '../components/LetterCard';
import { Postmark } from '../components/Postmark';
import { PageTitle } from '../components/Layout';
import { ApiError, api, type Letter, type WallFilters } from '../lib/api';
import { useApp } from '../lib/app-context';
import { recentlySent, wasDeleted } from '../lib/just-sent';
import { CONTINENTS, continentOf, countries, countryName } from '../lib/places';
import { useLetterActions } from '../lib/use-actions';

// Os filtros ficam na URL (?continente=NA&pais=US&cidade=Chicago) para
// que um mural filtrado possa ser compartilhado.
function readFilters(search: string): WallFilters {
  const q = new URLSearchParams(search);
  return {
    continent: q.get('continente')?.toUpperCase() || null,
    country: q.get('pais')?.toUpperCase() || null,
    city: q.get('cidade') || null,
  };
}

function placeLabel(f: WallFilters): string | null {
  if (f.city) return f.city;
  if (f.country) return countryName(f.country);
  if (f.continent) return CONTINENTS.find((c) => c.code === f.continent)?.name ?? null;
  return null;
}

function matches(l: Letter, f: WallFilters): boolean {
  if (f.continent && l.continent !== f.continent) return false;
  if (f.country && l.country !== f.country) return false;
  if (f.city && (l.city ?? '').toLowerCase() !== f.city.trim().toLowerCase()) return false;
  return true;
}

export function Wall() {
  const search = useSearch();
  const [, navigate] = useLocation();
  const filters = readFilters(search);
  const { site, mine } = useApp();
  const myLetter = mine?.find((l) => l.status !== 'removed') ?? null;

  const [letters, setLetters] = useState<Letter[]>([]);
  const [loading, setLoading] = useState(true);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = `${filters.continent}|${filters.country}|${filters.city}`;

  const loadPage = useCallback(
    async (reset: boolean, current: Letter[]) => {
      setLoading(true);
      setError(null);
      try {
        const last = reset ? undefined : current[current.length - 1];
        const page = await api.letters(filters, last && { at: last.created_at, id: last.id });
        let next = (reset ? page : [...current, ...page]).filter((l) => !wasDeleted(l.id));
        // Carta enviada há pouco por esta pessoa ainda pode não estar no cache
        // do mural: mostra no topo (só no mural sem filtro ou no filtro dela).
        const sent = reset ? recentlySent() : null;
        if (sent && !next.some((l) => l.id === sent.id) && matches(sent, filters)) next = [sent, ...next];
        setLetters(next);
        setDone(page.length < 30);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Não deu para carregar as cartas.');
      } finally {
        setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );

  useEffect(() => {
    void loadPage(true, []);
  }, [loadPage]);

  // Carrega mais quando o fim do mural aparece na tela.
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || done || loading || error) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) void loadPage(false, letters);
    }, { rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [done, loading, error, letters, loadPage]);

  const setCount = useCallback((id: string, count: number) => {
    setLetters((ls) => ls.map((l) => (l.id === id ? { ...l, nice_count: count } : l)));
  }, []);
  const actions = useLetterActions(setCount);

  const applyFilters = (next: WallFilters) => {
    const q = new URLSearchParams();
    if (next.continent) q.set('continente', next.continent);
    if (next.country) q.set('pais', next.country);
    if (next.city) q.set('cidade', next.city);
    const qs = q.toString();
    navigate(qs ? `/?${qs}` : '/', { replace: true });
  };

  const place = placeLabel(filters);
  const closed = Boolean(site?.is_closed);

  return (
    <>
      <PageTitle title={place ? `Cartas de ${place}` : 'Cartas para o Papai Noel'} />
      <section className="hero">
        <div className="hero-text">
          <h1>Cartas para o Papai Noel</h1>
          <p className="lead">
            {closed
              ? 'O correio do Polo Norte fechou para este Natal. Leia o que gente do mundo todo pediu este ano.'
              : 'Leia o que gente do mundo todo pediu este ano e mande a sua até 24 de dezembro.'}
          </p>
          {myLetter ? (
            <Link
              href={myLetter.status === 'published' ? `/carta/${myLetter.id}` : '/minhas-cartas'}
              className="button button-light button-big"
            >
              Ver a minha carta
            </Link>
          ) : (
            !closed && (
              <Link href="/escrever" className="button button-red button-big">
                Escrever minha carta
              </Link>
            )
          )}
          <Countdown />
        </div>
        <div className="hero-mark">
          <Postmark
            city={null}
            country="BR"
            date=""
            top="Polo Norte"
            bottom="Última coleta"
            dateLabel="24 DEZ 2026"
            size={190}
            className="postmark-hero"
            decorative
          />
        </div>
      </section>

      <Filters value={filters} onChange={applyFilters} />

      <section aria-label={place ? `Cartas de ${place}` : 'Todas as cartas'}>
        {place && (
          <p className="filter-summary">
            Cartas de <strong>{place}</strong>{' '}
            <button type="button" className="text-button" onClick={() => applyFilters({})}>
              Ver todas
            </button>
          </p>
        )}

        <div className="wall">
          {letters.map((l) => (
            <LetterCard
              key={l.id}
              letter={l}
              onNice={actions.nice}
              onPix={actions.pix}
              closed={closed}
              voted={actions.voted.has(l.id)}
            />
          ))}
        </div>

        {!loading && !error && letters.length === 0 && (
          <div className="empty">
            <p>{place ? `Ainda não chegou nenhuma carta de ${place}.` : 'Ainda não chegou nenhuma carta.'}</p>
            {!closed && (
              <Link href="/escrever" className="button button-red">
                Escrever a primeira
              </Link>
            )}
          </div>
        )}
        {error && (
          <div className="empty">
            <p className="error">{error}</p>
            <button type="button" className="button button-light" onClick={() => void loadPage(letters.length === 0, letters)}>
              Tentar de novo
            </button>
          </div>
        )}
        {loading && <p className="loading">Abrindo o saco de cartas…</p>}
        <div ref={sentinel} />
      </section>
      {actions.dialogs}
    </>
  );
}

function Filters({ value, onChange }: { value: WallFilters; onChange: (f: WallFilters) => void }) {
  const [city, setCity] = useState(value.city ?? '');
  useEffect(() => setCity(value.city ?? ''), [value.city]);

  const countryList = countries(value.continent);
  const submitCity = (e: FormEvent) => {
    e.preventDefault();
    onChange({ ...value, city: city.trim() || null });
  };

  return (
    <form className="filters" onSubmit={submitCity} role="search" aria-label="Filtrar cartas por lugar">
      <label className="field">
        <span>Continente</span>
        <select
          value={value.continent ?? ''}
          onChange={(e) => onChange({ continent: e.target.value || null, country: null, city: null })}
        >
          <option value="">Todos</option>
          {CONTINENTS.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>País</span>
        <select
          value={value.country ?? ''}
          onChange={(e) => {
            const country = e.target.value || null;
            onChange({ continent: country ? continentOf(country) ?? null : value.continent, country, city: null });
          }}
        >
          <option value="">Todos</option>
          {countryList.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field field-grow">
        <span>Cidade</span>
        <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="ex.: Palmas, Chicago" maxLength={80} />
      </label>
      <button className="button button-blue">Filtrar</button>
    </form>
  );
}
