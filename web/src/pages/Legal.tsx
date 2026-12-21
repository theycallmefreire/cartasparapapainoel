import { PageTitle } from '../components/Layout';
import { CLOSES_LABEL, CONTACT_EMAIL, REPO_URL } from '../lib/config';

// Rascunhos em linguagem simples. Revisar com um advogado antes do lançamento.

export function Terms() {
  return (
    <article className="legal">
      <PageTitle title="Termos de uso" />
      <h1>Termos de uso</h1>
      <p className="muted">Atualizado em 16 de dezembro de 2026.</p>

      <h2>O que é o site</h2>
      <p>
        Um mural público de cartas ao Papai Noel. Qualquer pessoa lê. Para escrever, marcar "foi bonzinho", ver um Pix
        ou denunciar, é preciso entrar com uma conta do GitHub ou do Google. O código do site é aberto e está no{' '}
        <a href={REPO_URL}>GitHub</a>.
      </p>

      <h2>Crianças</h2>
      <p>
        Crianças podem escrever junto com um adulto responsável, usando a conta desse adulto. O responsável responde pelo
        que é publicado.
      </p>

      <h2>O que você pode publicar</h2>
      <ul>
        <li>Cartas de até 500 caracteres, públicas para qualquer pessoa ler e compartilhar.</li>
        <li>Nada de nome completo, endereço, escola, telefone, e-mail ou links. O site recusa telefones, e-mails e links.</li>
        <li>Nada ofensivo, violento, sexual, discriminatório ou que engane outras pessoas.</li>
        <li>Uma carta por conta neste Natal. Para mudar a sua, apague (o site pede um motivo) e escreva de novo.</li>
      </ul>

      <h2>Pix</h2>
      <p>
        Quem escreve pode deixar uma chave Pix aleatória para receber ajuda. O dinheiro vai direto do banco de quem paga
        para o banco de quem recebe. O site não recebe, não guarda e não garante nenhum pagamento, e não verifica quem é
        o dono da chave. Antes de pagar, confira o nome de quem recebe no app do seu banco.
      </p>

      <h2>Moderação</h2>
      <p>
        Qualquer pessoa logada pode denunciar uma carta. A equipe revisa as denúncias e pode remover cartas que quebrem
        estas regras. Em caso de golpe, a conta perde o direito de enviar novas cartas. Cartas com muitas denúncias ficam
        ocultas até a revisão.
      </p>

      <h2>Prazo</h2>
      <p>
        Cartas, votos e denúncias são aceitos até {CLOSES_LABEL}. Depois disso, o mural continua aberto para leitura.
      </p>

      <h2>Contato</h2>
      <p>{CONTACT_EMAIL}</p>
    </article>
  );
}

export function Privacy() {
  return (
    <article className="legal">
      <PageTitle title="Privacidade" />
      <h1>Política de privacidade</h1>
      <p className="muted">Atualizado em 16 de dezembro de 2026.</p>

      <h2>O que guardamos</h2>
      <ul>
        <li>
          <strong>Do seu login (GitHub ou Google):</strong> e-mail e um identificador da conta. O e-mail nunca aparece no
          site. Não guardamos senha.
        </li>
        <li>
          <strong>O que você escreve:</strong> apelido, título, letra escolhida e texto da carta, país e cidade que você escolheu, e a chave Pix
          aleatória, se você informar.
        </li>
        <li>
          <strong>Suas ações:</strong> em quais cartas você marcou "foi bonzinho", as denúncias que fez e quando consultou
          um Pix (para limitar abusos).
        </li>
      </ul>

      <h2>O que é público</h2>
      <p>
        Apelido, título e texto da carta, país, cidade, data e número de "bonzinhos". A chave Pix aparece só para quem estiver
        logado e clicar em "Ajudar com Pix".
      </p>

      <h2>O que não fazemos</h2>
      <ul>
        <li>Não guardamos seu endereço IP. A conexão é usada só para sugerir país e cidade no formulário.</li>
        <li>Não usamos anúncios nem rastreadores de terceiros.</li>
        <li>Não vendemos nem repassamos seus dados.</li>
      </ul>

      <h2>Quem processa os dados</h2>
      <p>
        Supabase (banco de dados e login), Cloudflare (hospedagem e verificação anti-robô) e Resend (e-mail de alerta de
        denúncias para a equipe). GitHub e Google fazem o seu login. A página "Sobre nós" carrega a foto e os dados públicos do perfil do criador
        direto do GitHub.
      </p>

      <h2>Seus direitos</h2>
      <p>
        Você pode apagar sua carta a qualquer momento em "Minhas cartas". O site pergunta o motivo; a resposta fica guardada
        só para a equipe entender o que melhorar. Para apagar sua conta e todos os dados, ou
        pedir uma cópia deles, escreva para {CONTACT_EMAIL}.
      </p>
    </article>
  );
}
