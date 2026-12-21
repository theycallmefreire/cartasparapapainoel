import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { ApiError, api } from '../lib/api';
import { useApp } from '../lib/app-context';
import { forgetSent, rememberDeleted } from '../lib/just-sent';
import { Modal } from './Modal';

// ---------------------------------------------------------------------------
// Login: só GitHub e Google. Abre quando alguém tenta escrever, votar ou ver
// o Pix sem estar logado; depois do login a pessoa volta para onde estava.
// ---------------------------------------------------------------------------
export function LoginDialog() {
  const { loginReturnTo, closeLogin, signIn } = useApp();
  const [busy, setBusy] = useState<'github' | 'google' | null>(null);

  const go = async (p: 'github' | 'google') => {
    setBusy(p);
    try {
      await signIn(p);
    } catch {
      setBusy(null);
    }
  };

  return (
    <Modal open={loginReturnTo !== null} onClose={closeLogin} title="Entrar para continuar">
      <p className="muted">Ler é livre. Para escrever, marcar "bonzinho" ou ver um Pix, entre com uma destas contas.</p>
      <div className="stack">
        <button type="button" className="button button-dark" onClick={() => go('github')} disabled={busy !== null}>
          <GitHubMark /> {busy === 'github' ? 'Abrindo o GitHub…' : 'Entrar com GitHub'}
        </button>
        <button type="button" className="button button-light" onClick={() => go('google')} disabled={busy !== null}>
          <GoogleMark /> {busy === 'google' ? 'Abrindo o Google…' : 'Entrar com Google'}
        </button>
      </div>
      <p className="fine">
        Não guardamos senha. Do seu login usamos só o e-mail, que nunca aparece no site. Crianças: escrevam junto com
        um adulto, usando a conta dele.
      </p>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Apelido: obrigatório no primeiro login. É o único nome que aparece no site.
// ---------------------------------------------------------------------------
export function NicknameDialog() {
  const { session, profile, refreshProfile } = useApp();
  const open = Boolean(session && profile && !profile.nickname);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.setNickname(value);
      await refreshProfile();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não deu para salvar. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={() => {}} title="Escolha seu apelido" dismissable={false}>
      <form onSubmit={submit} className="stack">
        <p className="muted">É assim que suas cartas vão ser assinadas. Não use seu nome completo.</p>
        <label className="field">
          <span>Apelido</span>
          <input
            value={value}
            onChange={(e) => setValue(e.target.value)}
            minLength={3}
            maxLength={24}
            pattern="[A-Za-z0-9_\-]{3,24}"
            placeholder="ex.: duende_do_norte"
            autoComplete="nickname"
            required
            autoFocus
          />
          <small>De 3 a 24 letras, números, _ ou -, sem espaços.</small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button button-red" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar apelido'}
        </button>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Pix: a chave só chega aqui depois do clique de alguém logado.
// ---------------------------------------------------------------------------
export function PixDialog({ letterId, nickname, onClose }: { letterId: string | null; nickname: string; onClose: () => void }) {
  const [data, setData] = useState<{ code: string; qr: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!letterId) return;
    let stop = false;
    setData(null);
    setError(null);
    setCopied(false);
    api
      .pix(letterId)
      .then(async (r) => {
        const { default: QRCode } = await import('qrcode'); // só carrega quando alguém abre um Pix
        const qr = await QRCode.toDataURL(r.copia_e_cola, { margin: 1, width: 480, color: { dark: '#2B2118', light: '#FFFDF7' } });
        if (!stop) setData({ code: r.copia_e_cola, qr });
      })
      .catch((err) => !stop && setError(err instanceof ApiError ? err.message : 'Não deu para carregar o Pix.'));
    return () => {
      stop = true;
    };
  }, [letterId]);

  const copy = async () => {
    if (!data) return;
    await navigator.clipboard.writeText(data.code);
    setCopied(true);
  };

  return (
    <Modal open={letterId !== null} onClose={onClose} title={`Ajudar @${nickname} com Pix`}>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && <p className="muted">Gerando o QR Code…</p>}
      {data && (
        <div className="stack pix">
          <img src={data.qr} alt="QR Code do Pix" width={240} height={240} />
          <p className="muted">Abra o app do seu banco, escolha Pix e leia o código, ou use o Pix copia e cola. Você escolhe o valor.</p>
          <button type="button" className="button button-blue" onClick={copy}>
            {copied ? 'Código copiado' : 'Copiar código Pix'}
          </button>
          <p className="warning">
            Antes de confirmar, confira no app do banco o nome de quem vai receber. O site não verifica quem está do outro
            lado e não participa do pagamento.
          </p>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Denúncia: vai para o e-mail do admin, que decide.
// ---------------------------------------------------------------------------
const REASONS = [
  { value: 'golpe', label: 'Pedido falso ou golpe' },
  { value: 'ofensivo', label: 'Conteúdo ofensivo ou impróprio' },
  { value: 'dados_pessoais', label: 'Mostra dados pessoais (endereço, escola, telefone)' },
  { value: 'outro', label: 'Outro motivo' },
];

export function ReportDialog({ letterId, onClose }: { letterId: string | null; onClose: () => void }) {
  const [reason, setReason] = useState('golpe');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setState('idle');
    setError(null);
  }, [letterId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!letterId) return;
    setState('busy');
    try {
      await api.report(letterId, reason);
      setState('done');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não deu para enviar. Tente de novo.');
      setState('idle');
    }
  };

  return (
    <Modal open={letterId !== null} onClose={onClose} title="Denunciar carta">
      {state === 'done' ? (
        <div className="stack">
          <p>Denúncia enviada. A equipe vai revisar esta carta.</p>
          <button type="button" className="button button-light" onClick={onClose}>
            Fechar
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="stack">
          <fieldset className="choices">
            <legend className="muted">O que há de errado?</legend>
            {REASONS.map((r) => (
              <label key={r.value} className="choice">
                <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} />
                {r.label}
              </label>
            ))}
          </fieldset>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button className="button button-red" disabled={state === 'busy'}>
            {state === 'busy' ? 'Enviando…' : 'Enviar denúncia'}
          </button>
        </form>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Apagar a própria carta: pede o motivo (texto livre, só a equipe vê),
// apaga e leva direto para escrever outra. Fechar a janela cancela.
// ---------------------------------------------------------------------------
const REASON_MAX = 500;

export function DeleteLetterDialog({ letterId, onClose }: { letterId: string | null; onClose: () => void }) {
  const [, navigate] = useLocation();
  const { refreshMine, site } = useApp();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canWrite = !site?.is_closed;

  useEffect(() => {
    setReason('');
    setError(null);
    setBusy(false);
  }, [letterId]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!letterId || !reason.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteLetter(letterId, reason.trim());
    } catch (err) {
      // 404: a carta já não existe (apagada em outra aba, por exemplo). Segue como apagada.
      if (!(err instanceof ApiError && err.status === 404)) {
        setError(err instanceof ApiError ? err.message : 'Não deu para apagar. Tente de novo.');
        setBusy(false);
        return;
      }
    }
    rememberDeleted(letterId);
    forgetSent();
    const left = (await refreshMine()).filter((l) => l.id !== letterId && l.status !== 'removed');
    onClose();
    // Sem outra carta: vai direto escrever a nova. (Contas antigas podem ter mais de uma.)
    navigate(canWrite && left.length === 0 ? '/escrever' : '/minhas-cartas');
  };

  return (
    <Modal open={letterId !== null} onClose={onClose} title="Apagar a minha carta" dismissable={!busy}>
      <form onSubmit={submit} className="stack">
        <p>
          A carta sai do mural e os "bonzinhos" dela se perdem. Não dá para desfazer.
          {canWrite && ' Depois você já pode escrever outra.'}
        </p>
        <label className="field">
          <span>Por que você quer apagar?</span>
          <textarea
            className="reason-input"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={REASON_MAX}
            rows={3}
            required
            placeholder="Ex.: quero escrever de outro jeito"
          />
          <small>Só a equipe do site lê a sua resposta.</small>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="share">
          <button className="button button-red" disabled={busy || !reason.trim()}>
            {busy ? 'Apagando…' : canWrite ? 'Apagar e escrever outra' : 'Apagar carta'}
          </button>
          <button type="button" className="button button-light" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// Compartilhar: link da carta (a prévia com imagem é montada pelo Worker).
// ---------------------------------------------------------------------------
export function ShareButtons({ letterId, nickname }: { letterId: string; nickname: string }) {
  const url = `${window.location.origin}/carta/${letterId}`;
  const text = `Escrevi uma carta para o Papai Noel. Escreva a sua também!`;
  const [copied, setCopied] = useState(false);
  const canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  return (
    <div className="share">
      {canShare && (
        <button
          type="button"
          className="button button-red"
          onClick={() => navigator.share({ title: `Carta de @${nickname} para o Papai Noel`, text, url }).catch(() => {})}
        >
          Compartilhar
        </button>
      )}
      <a className="button button-light" href={`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`} target="_blank" rel="noreferrer">
        Enviar no WhatsApp
      </a>
      <button
        type="button"
        className="button button-light"
        onClick={async () => {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }}
      >
        {copied ? 'Link copiado' : 'Copiar link'}
      </button>
    </div>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" width="18" height="18" aria-hidden="true">
      <path
        fill="currentColor"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
