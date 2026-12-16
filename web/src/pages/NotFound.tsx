import { Link } from 'wouter';
import { PageTitle } from '../components/Layout';

export function NotFound({ what = 'página' }: { what?: 'página' | 'carta' }) {
  return (
    <section className="page-message">
      <PageTitle title={what === 'carta' ? 'Carta não encontrada' : 'Página não encontrada'} />
      <h1>{what === 'carta' ? 'Carta não encontrada' : 'Página não encontrada'}</h1>
      <p>
        {what === 'carta'
          ? 'Esta carta foi apagada por quem escreveu ou removida por violar as regras do site.'
          : 'O endereço pode estar errado ou a página não existe mais.'}
      </p>
      <Link href="/" className="button button-red">
        Voltar para o mural
      </Link>
    </section>
  );
}
