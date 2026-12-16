import { supabase } from './supabase';
export class ApiError extends Error { constructor(message: string, public readonly status: number, public readonly code?: string) { super(message); this.name = 'ApiError'; } }
const base = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const headers = new Headers(init.headers);
  if (data.session?.access_token) headers.set('Authorization', `Bearer ${data.session.access_token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  let response: Response;
  try { response = await fetch(`${base}${path}`, { ...init, headers }); }
  catch { throw new ApiError('The API could not be reached. Check that the backend is running.', 0, 'NETWORK'); }
  if (response.status === 401) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    if (refreshed.session) {
      headers.set('Authorization', `Bearer ${refreshed.session.access_token}`);
      response = await fetch(`${base}${path}`, { ...init, headers });
    }
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (!response.ok) {
    const body = contentType.includes('application/json') ? await response.json().catch(() => ({})) as { message?: string; error?: string } : {};
    if (response.status === 401) await supabase.auth.signOut();
    throw new ApiError(body.message ?? `Request failed with status ${response.status}.`, response.status, body.error);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}
export const get = <T>(path: string) => api<T>(path);
export const post = <T>(path: string, body: unknown) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });
export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export async function download(path: string, filename: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new ApiError('Sign in to export proof reports.', 401);
  const response = await fetch(`${base}${path}`, { headers: { Authorization: `Bearer ${data.session.access_token}` } });
  if (!response.ok) { const body = await response.json().catch(() => ({})) as { message?: string }; throw new ApiError(body.message ?? 'The report could not be downloaded.', response.status); }
  const blob = await response.blob(); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = filename; document.body.append(link); link.click(); link.remove(); URL.revokeObjectURL(url);
}
