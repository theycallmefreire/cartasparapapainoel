import { Route, Switch } from 'wouter';
import { Layout } from './components/Layout';
import { About } from './pages/About';
import { AppProvider } from './lib/app-context';
import { Privacy, Terms } from './pages/Legal';
import { LetterPage } from './pages/LetterPage';
import { MyLetters } from './pages/MyLetters';
import { NotFound } from './pages/NotFound';
import { Wall } from './pages/Wall';
import { WritePage } from './pages/WritePage';

export default function App() {
  return (
    <AppProvider>
      <Layout>
        <Switch>
          <Route path="/" component={Wall} />
          <Route path="/carta/:id">{(p) => <LetterPage id={p.id} />}</Route>
          <Route path="/escrever" component={WritePage} />
          <Route path="/minhas-cartas" component={MyLetters} />
          <Route path="/sobre" component={About} />
          <Route path="/termos" component={Terms} />
          <Route path="/privacidade" component={Privacy} />
          <Route>
            <NotFound />
          </Route>
        </Switch>
      </Layout>
    </AppProvider>
  );
}
