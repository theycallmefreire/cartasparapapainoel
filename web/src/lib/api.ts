import { supabase } from './supabase';

export interface Letter {
  id: string;
  title: string;
  body: string;
  font: string;
  continent: string;
  country: string;
  city: string | null;
  nickname: string;
  nice_count: number;
  has_pix: boolean;
  created_at: string;
}

export interface MyLetter {
  id: string;
  title: string;
  body: string;
  font: string;
  city: string | null;
  country: string;
  status: 'published' | 'hidden' | 'removed';
  nice_count: number;
  created_at: string;
}

export interface SiteState {
  server_now: string;
  is_closed: boolean;
  is_christmas: boolean;
}

export interface Profile {
  nickname: string | null;
  can_post: boolean;
}

export interface WallFilters {
  continent?: string | null;
  country?: string | null;
  city?: string | null;
}

/** Erro vindo da API, já com a mensagem em português para mostrar na tela. */
export class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, opts: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.auth) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new ApiError(401, 'UNAUTHENTICATED', 'Entre com GitHub ou Google para continuar.');
    headers.Authorization = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  } catch {
    throw new ApiError(0, 'OFFLINE', 'Sem conexão. Confira a internet e tente de novo.');
  }

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error ?? 'ERROR', data?.message ?? 'Algo deu errado. Tente de novo.');
  }
  return data as T;
}

export const api = {
  state: () => request<SiteState>('/state'),
  geo: () => request<{ country: string | null; city: string | null }>('/geo'),

  letters(filters: WallFilters, before?: { at: string; id: string }) {
    const q = new URLSearchParams();
    if (filters.continent) q.set('continent', filters.continent);
    if (filters.country) q.set('country', filters.country);
    if (filters.city) q.set('city', filters.city);
    if (before) {
      q.set('before_at', before.at);
      q.set('before_id', before.id);
    }
    const qs = q.toString();
    return request<Letter[]>(`/letters${qs ? `?${qs}` : ''}`);
  },
  letter: (id: string) => request<Letter>(`/letters/${id}`),

  createLetter: (input: { title: string; font: string; body: string; country: string; city: string; pix_key: string; turnstile_token: string }) =>
    request<{ id: string }>('/letters', { method: 'POST', body: input, auth: true }),
  nice: (id: string) => request<{ nice_count: number }>(`/letters/${id}/nice`, { method: 'POST', auth: true }),
  pix: (id: string) => request<{ pix_key: string; copia_e_cola: string }>(`/letters/${id}/pix`, { auth: true }),
  report: (id: string, reason: string) =>
    request<{ ok: true }>(`/letters/${id}/report`, { method: 'POST', body: { reason }, auth: true }),

  me: () => request<Profile>('/me', { auth: true }),
  setNickname: (nickname: string) =>
    request<{ nickname: string }>('/me/nickname', { method: 'PUT', body: { nickname }, auth: true }),
  myLetters: () => request<MyLetter[]>('/me/letters', { auth: true }),
  deleteLetter: (id: string, reason: string) =>
    request<{ ok: true }>(`/me/letters/${id}`, { method: 'DELETE', body: { reason }, auth: true }),
};
