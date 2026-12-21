import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'wouter';
import { useApp } from '../lib/app-context';
import { CLOSES_LABEL, REPO_URL } from '../lib/config';
import { LoginDialog, NicknameDialog } from './Dialogs';
import { Postmark } from './Postmark';

export function Layout({ children }: { children: ReactNode }) {
  const { site } = useApp();
  return (
    <>
      <a className="skip" href="#conteudo">
        Pular para o conteúdo
      </a>
      <div className="airmail" aria-hidden="true" />
      <Header />
      {site?.is_closed && !site.is_christmas && (
        <p className="banner">As cartas fecharam em {CLOSES_LABEL}. Ainda dá para ler todas e ajudar com Pix.</p>
      )}
      <main id="conteudo">{children}</main>
      <Footer />
      <LoginDialog />
      <NicknameDialog />
      <ChristmasOverlay />
    </>
  );
}

function Header() {
  const { session, profile, askLogin, signOut, site, mine } = useApp();
  const hasLetter = Boolean(mine?.some((l) => l.status !== 'removed'));
  return (
    <header className="site-header">
      <Link href="/" className="brand">
        Cartas para o Papai Noel
      </Link>
      <nav className="site-nav" aria-label="Principal">
        {!site?.is_closed && !hasLetter && (
          <Link href="/escrever" className="button button-red button-small">
            Escrever carta
          </Link>
        )}
        {session ? (
          <>
            <Link href="/minhas-cartas" className="nav-link">
              {profile?.nickname ? `@${profile.nickname}` : 'Minhas cartas'}
            </Link>
            <button type="button" className="nav-link" onClick={() => void signOut()}>
              Sair
            </button>
          </>
        ) : (
          <button type="button" className="nav-link" onClick={() => askLogin()}>
            Entrar
          </button>
        )}
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <p>Um projeto de código aberto, feito no Brasil.</p>
      <nav aria-label="Rodapé">
        <Link href="/sobre">Sobre nós</Link>
        <Link href="/termos">Termos de uso</Link>
        <Link href="/privacidade">Privacidade</Link>
        <a href={REPO_URL} target="_blank" rel="noreferrer">
          Código no GitHub
        </a>
      </nav>
    </footer>
  );
}

// Tela de Natal: aparece uma vez por navegador a partir de 25/12 00:00
// (horário de Brasília, pela hora do servidor).
const SEEN_KEY = 'natal-visto-2026';

function ChristmasOverlay() {
  const { site, session } = useApp();
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!site?.is_christmas) return;
    try {
      if (!localStorage.getItem(SEEN_KEY)) setShow(true);
    } catch {
      setShow(true);
    }
  }, [site?.is_christmas]);

  if (!show) return null;
  const close = () => {
    try {
      localStorage.setItem(SEEN_KEY, '1');
    } catch {
      /* navegador sem armazenamento: só fecha */
    }
    setShow(false);
  };

  return (
    <div className="christmas" role="dialog" aria-modal="true" aria-labelledby="natal-titulo">
      <div className="christmas-sky" aria-hidden="true" />
      <div className="christmas-card">
        <Postmark
          city={null}
          country="BR"
          date=""
          top="Polo Norte"
          bottom="Entregue"
          dateLabel="25 DEZ 2026"
          size={130}
          decorative
        />
        <h1 id="natal-titulo">Feliz Natal!</h1>
        <p>
          O Papai Noel leu as cartas. Quem escreveu encontra a resposta dele em "Minhas cartas".
        </p>
        <div className="share">
          {session && (
            <Link href="/minhas-cartas" className="button button-red" onClick={close}>
              Ver a resposta do Papai Noel
            </Link>
          )}
          <button type="button" className="button button-light" onClick={close}>
            Ver o mural
          </button>
        </div>
      </div>
    </div>
  );
}

export function PageTitle({ title }: { title: string }) {
  useEffect(() => {
    document.title = title === 'Cartas para o Papai Noel' ? title : `${title} | Cartas para o Papai Noel`;
  }, [title]);
  return null;
}
