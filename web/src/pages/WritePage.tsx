import { useEffect, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'wouter';
import { DeleteLetterDialog } from '../components/Dialogs';
import { GiftNote } from '../components/GiftNote';
import { PageTitle } from '../components/Layout';
import { Turnstile } from '../components/Turnstile';
import { ApiError, api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { CLOSES_LABEL } from '../lib/config';
import { FONTS, fontClass, type FontId } from '../lib/fonts';
import { countries } from '../lib/places';

const MAX = 500;
const TITLE_MAX = 60;
const PIX_RANDOM = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function WritePage() {
  const { site, session, profile, ready, askLogin, mine } = useApp();
  const existing = mine?.find((l) => l.status !== 'removed');
  const [deleting, setDeleting] = useState(false);

  if (site?.is_closed) {
    return (
      <section className="page-message">
        <PageTitle title="Escrever carta" />
        <h1>O correio fechou</h1>
        <p>As cartas fecharam em {CLOSES_LABEL}. Ainda dá para ler todas no mural.</p>
        <Link href="/" className="button button-light">
          Ver o mural
        </Link>
      </section>
    );
  }
  if (!ready) return <p className="loading page-message">Carregando…</p>;
  if (!session) {
    return (
      <section className="page-message">
        <PageTitle title="Escrever carta" />
        <h1>Escrever para o Papai Noel</h1>
        <p>Para mandar a sua carta, entre com GitHub ou Google. Leva poucos segundos e não pede senha.</p>
        <button type="button" className="button button-red" onClick={() => askLogin('/escrever')}>
          Entrar para escrever
        </button>
      </section>
    );
  }
  if (profile && !profile.can_post) {
    return (
      <section className="page-message">
        <PageTitle title="Escrever carta" />
        <h1>Esta conta não pode enviar cartas</h1>
        <p>Uma carta desta conta foi removida por violar as regras do site. Veja os detalhes em "Minhas cartas".</p>
        <Link href="/minhas-cartas" className="button button-light">
          Minhas cartas
        </Link>
      </section>
    );
  }
  if (mine === null) return <p className="loading page-message">Carregando…</p>;
  if (existing) {
    return (
      <section className="page-message">
        <PageTitle title="Escrever carta" />
        <h1>Você já mandou a sua carta</h1>
        <p>Cada pessoa escreve uma carta por Natal. Para mudar alguma coisa, apague a sua e escreva de novo.</p>
        <div className="share">
          {existing.status === 'published' && (
            <Link href={`/carta/${existing.id}`} className="button button-red">
              Ver a minha carta
            </Link>
          )}
          <button type="button" className="button button-light" onClick={() => setDeleting(true)}>
            Apagar e escrever outra
          </button>
        </div>
        <DeleteLetterDialog letterId={deleting ? existing.id : null} onClose={() => setDeleting(false)} />
      </section>
    );
  }
  return <WriteForm />;
}

function WriteForm() {
  const [, navigate] = useLocation();
  const { refreshMine } = useApp();
  const [title, setTitle] = useState('');
  const [font, setFont] = useState<FontId>('caveat');
  const [body, setBody] = useState('');
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');
  const [wantsPix, setWantsPix] = useState(false);
  const [pix, setPix] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Sugere país e cidade pela conexão; a pessoa pode mudar.
  useEffect(() => {
    api
      .geo()
      .then((g) => {
        setCountry((c) => c || g.country || 'BR');
        setCity((c) => c || g.city || '');
      })
      .catch(() => setCountry((c) => c || 'BR'));
  }, []);

  const left = MAX - [...body].length;
  const pixInvalid = wantsPix && pix.trim() !== '' && !PIX_RANDOM.test(pix.trim());

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!token) return setError('Espere a confirmação anti-robô aparecer abaixo do botão e tente de novo.');
    if (pixInvalid) return setError('Use uma chave Pix aleatória (não use CPF, celular ou e-mail).');
    setBusy(true);
    try {
      const { id } = await api.createLetter({
        title: title.trim(),
        font,
        body,
        country,
        city,
        pix_key: wantsPix ? pix.trim() : '',
        turnstile_token: token,
      });
      await refreshMine();
      navigate(`/carta/${id}?enviada=1`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não deu para enviar. Tente de novo.');
      if (err instanceof ApiError && err.code === 'SEASON_LIMIT') void refreshMine();
      // cada confirmação anti-robô vale uma vez: gera outra
      setToken(null);
      setTurnstileKey((k) => k + 1);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="write">
      <PageTitle title="Escrever carta" />
      <form className={`airmail-paper ${fontClass(font)}`} onSubmit={submit}>
        <h1>Sua carta</h1>
        <GiftNote />

        <fieldset className="font-picker">
          <legend>Escolha a letra</legend>
          <div className="font-options">
            {FONTS.map((f) => (
              <label key={f.id} className={`font-option ${fontClass(f.id)}`}>
                <input
                  type="radio"
                  name="letra"
                  value={f.id}
                  checked={font === f.id}
                  onChange={() => setFont(f.id)}
                />
                <span className="font-sample" aria-hidden="true">
                  Papai Noel
                </span>
                <span className="font-name">{f.label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <label className="field">
          <span>Título</span>
          <input
            className="title-input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TITLE_MAX}
            placeholder="Uma bicicleta vermelha"
            required
            aria-describedby="titulo-dica"
          />
          <small id="titulo-dica">É o que aparece no mural com a carta fechada. Até {TITLE_MAX} caracteres.</small>
        </label>

        <label className="field">
          <span>Carta</span>
          <textarea
            className="handwriting"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Querido Papai Noel, este ano eu…"
            rows={9}
            required
            aria-describedby="restam aviso"
          />
        </label>
        <p id="restam" className={`counter${left < 0 ? ' is-over' : ''}`} aria-live="polite">
          {left >= 0 ? `${left} caracteres restantes` : `${-left} caracteres além do limite`}
        </p>
        <p id="aviso" className="warning">
          Não escreva nome completo, endereço, escola, telefone nem links. Cartas com telefone, e-mail ou link são recusadas.
          Cada pessoa manda uma carta só, então escreva com calma.
        </p>

        <div className="row">
          <label className="field">
            <span>País</span>
            <select value={country} onChange={(e) => setCountry(e.target.value)} required>
              <option value="" disabled>
                Escolha
              </option>
              {countries().map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field field-grow">
            <span>Cidade (opcional)</span>
            <input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} autoComplete="address-level2" />
          </label>
        </div>

        <label className="choice">
          <input type="checkbox" checked={wantsPix} onChange={(e) => setWantsPix(e.target.checked)} />
          Quero receber ajuda via Pix (opcional)
        </label>
        {wantsPix && (
          <label className="field">
            <span>Chave Pix aleatória</span>
            <input
              value={pix}
              onChange={(e) => setPix(e.target.value)}
              placeholder="ex.: 1f2e3d4c-5b6a-4789-90ab-cdef01234567"
              aria-invalid={pixInvalid}
              spellCheck={false}
              autoComplete="off"
            />
            <small>
              Só chave aleatória: CPF, celular e e-mail ficariam expostos. Ela aparece apenas para quem estiver logado e
              clicar em "Ajudar com Pix". Criança: use a chave de um responsável.
            </small>
          </label>
        )}

        <Turnstile key={turnstileKey} onToken={setToken} />

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-red button-big" disabled={busy || left < 0 || !body.trim() || !title.trim() || !country}>
          {busy ? 'Enviando…' : 'Enviar carta'}
        </button>
      </form>
    </section>
  );
}
