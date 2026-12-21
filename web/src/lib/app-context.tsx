import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, type MyLetter, type Profile, type SiteState } from './api';
import { supabase } from './supabase';

interface AppValue {
  /** Aberto, fechado (depois de 24/12 23:59) ou já é Natal. */
  site: SiteState | null;
  /** Diferença entre o relógio do servidor e o do aparelho, em ms (para a contagem regressiva). */
  clockOffset: number;
  session: Session | null;
  /** null enquanto carrega ou sem login. */
  profile: Profile | null;
  /** true assim que já se sabe se há login. */
  ready: boolean;
  refreshProfile: () => Promise<void>;
  /** Cartas da pessoa logada (cada conta escreve uma). null enquanto carrega ou sem login. */
  mine: MyLetter[] | null;
  /** Busca de novo as cartas da pessoa e devolve a lista (vazia sem login). */
  refreshMine: () => Promise<MyLetter[]>;
  /** Abre a janela de login. Depois do login, a pessoa volta para `returnTo`. */
  askLogin: (returnTo?: string) => void;
  loginReturnTo: string | null;
  closeLogin: () => void;
  signIn: (provider: 'github' | 'google') => Promise<void>;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [site, setSite] = useState<SiteState | null>(null);
  const [clockOffset, setClockOffset] = useState(0);
  const [mine, setMine] = useState<MyLetter[] | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [loginReturnTo, setLoginReturnTo] = useState<string | null>(null);

  // Estado do site (aberto/fechado/Natal), pela hora do servidor.
  useEffect(() => {
    let stop = false;
    const load = () =>
      api
        .state()
        .then((s) => {
          if (stop) return;
          setSite(s);
          setClockOffset(Date.parse(s.server_now) - Date.now());
        })
        .catch(() => {});
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, []);

  // Sessão de login (o Supabase guarda no navegador e renova sozinho).
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;
  const refreshProfile = useCallback(async () => {
    if (!userId) {
      setProfile(null);
      return;
    }
    try {
      setProfile(await api.me());
    } catch {
      setProfile(null);
    }
  }, [userId]);

  useEffect(() => {
    void refreshProfile();
  }, [refreshProfile]);

  const refreshMine = useCallback(async (): Promise<MyLetter[]> => {
    if (!userId) {
      setMine(null);
      return [];
    }
    try {
      const list = await api.myLetters();
      setMine(list);
      return list;
    } catch {
      setMine(null);
      return [];
    }
  }, [userId]);

  useEffect(() => {
    void refreshMine();
  }, [refreshMine]);

  const value = useMemo<AppValue>(
    () => ({
      site,
      clockOffset,
      session,
      profile,
      ready,
      refreshProfile,
      mine,
      refreshMine,
      askLogin: (returnTo) => setLoginReturnTo(returnTo ?? window.location.pathname + window.location.search),
      loginReturnTo,
      closeLogin: () => setLoginReturnTo(null),
      signIn: async (provider) => {
        const path = loginReturnTo ?? window.location.pathname;
        await supabase.auth.signInWithOAuth({
          provider,
          options: { redirectTo: `${window.location.origin}${path}` },
        });
      },
      signOut: async () => {
        await supabase.auth.signOut();
        setProfile(null);
        setMine(null);
      },
    }),
    [site, clockOffset, session, profile, ready, refreshProfile, mine, refreshMine, loginReturnTo],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppValue {
  const v = useContext(AppContext);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
}
