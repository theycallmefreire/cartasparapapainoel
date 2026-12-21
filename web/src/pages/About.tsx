import { useEffect, useState } from 'react';
import { Link } from 'wouter';
import { PageTitle } from '../components/Layout';
import { CONTACT_EMAIL, REPO_OWNER, REPO_URL } from '../lib/config';

// Dados públicos do GitHub, buscados pelo navegador de quem visita.
// Se o GitHub não responder (ou passar do limite de consultas), a página
// mostra só a foto, o @ e os links, sem quebrar.
interface GitHubUser {
  name: string | null;
  bio: string | null;
  location: string | null;
  public_repos: number;
  followers: number;
}
interface GitHubRepo {
  description: string | null;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
}

const CACHE_KEY = 'sobre-github';
const REPO_NAME = REPO_URL.replace('https://github.com/', '');

function useGitHub() {
  const [data, setData] = useState<{ user: GitHubUser | null; repo: GitHubRepo | null } | null>(() => {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    if (data) return;
    let stop = false;
    const get = <T,>(path: string) =>
      fetch(`https://api.github.com/${path}`, { headers: { Accept: 'application/vnd.github+json' } })
        .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
        .catch(() => null);
    Promise.all([get<GitHubUser>(`users/${REPO_OWNER}`), get<GitHubRepo>(`repos/${REPO_NAME}`)]).then(([user, repo]) => {
      if (stop) return;
      const next = { user, repo };
      setData(next);
      if (user || repo) {
        try {
          sessionStorage.setItem(CACHE_KEY, JSON.stringify(next));
        } catch {
          /* sem armazenamento: busca de novo na próxima visita */
        }
      }
    });
    return () => {
      stop = true;
    };
  }, [data]);

  return data;
}

const count = (n: number, one: string, many: string) => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`;

export function About() {
  const gh = useGitHub();
  const user = gh?.user ?? null;
  const repo = gh?.repo ?? null;

  return (
    <article className="about">
      <PageTitle title="Sobre nós" />
      <h1>Sobre nós</h1>

      <section className="about-paper" aria-labelledby="por-que">
        <h2 id="por-que">Por que este site existe</h2>
        <p>
          Este site nasceu como um teste, só para aprender. A ideia era entender na prática, do começo ao fim, o que é
          preciso para colocar um site de verdade no ar: login sem senha, banco de dados, proteção contra robôs e golpes, e
          uma hospedagem que aguente muita gente sem custar nada.
        </p>
        <p>
          Cartas para o Papai Noel foi o tema escolhido porque é simples, alegre e qualquer pessoa entende. O código é aberto:
          dá para ler, aprender com ele e sugerir melhorias.
        </p>
        <p>
          Não é uma empresa e não tem fins lucrativos. A ajuda via Pix vai direto de uma pessoa para outra; o site não recebe
          nada.
        </p>
      </section>

      <div className="about-cards">
        <section className="about-paper about-person" aria-label="Quem fez">
          <span className="stamp-wrap">
            <span className="stamp">
              <img
                src={`https://github.com/${REPO_OWNER}.png?size=240`}
                alt={`Foto de perfil de @${REPO_OWNER} no GitHub`}
                width={120}
                height={120}
                loading="lazy"
              />
            </span>
          </span>
          <div>
            <h2>{user?.name ?? `@${REPO_OWNER}`}</h2>
            {user?.name && <p className="muted">@{REPO_OWNER}</p>}
            {user?.bio && <p>{user.bio}</p>}
            {user && (
              <p className="muted">
                {[user.location, count(user.public_repos, 'repositório', 'repositórios'), count(user.followers, 'seguidor', 'seguidores')]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
            <a className="button button-light" href={`https://github.com/${REPO_OWNER}`} target="_blank" rel="noreferrer">
              Ver perfil no GitHub
            </a>
          </div>
        </section>

        <section className="about-paper about-repo" aria-labelledby="repositorio">
          <h2 id="repositorio">{REPO_NAME.split('/')[1]}</h2>
          <p className="muted">Repositório de @{REPO_OWNER} no GitHub</p>
          <p>{repo?.description || 'O código completo deste site: páginas, servidor e banco de dados.'}</p>
          {repo && (
            <p className="muted">
              {[repo.language, count(repo.stargazers_count, 'estrela', 'estrelas'), count(repo.forks_count, 'cópia', 'cópias')]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}
          <a className="button button-dark" href={REPO_URL} target="_blank" rel="noreferrer">
            Ver o repositório
          </a>
        </section>
      </div>

      <p className="fine">
        Dúvidas ou sugestões: {CONTACT_EMAIL}. Leia também os <Link href="/termos">Termos de uso</Link> e a{' '}
        <Link href="/privacidade">Privacidade</Link>.
      </p>
    </article>
  );
}
