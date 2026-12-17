import { clearSession, readSession, writeSession } from '../storage/session';
import { queueBelongsTo } from '../utils/syncPolicy';
import type { ApiErrorBody, Session } from '../types';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
export class ApiError extends Error { constructor(message: string, public readonly status: number, public readonly code?: string) { super(message); this.name = 'ApiError'; } }
let refreshing: Promise<Session | null> | null = null;
function configured(): void { if (!API_URL) throw new ApiError('Set EXPO_PUBLIC_API_URL in mobile/.env before signing in.', 0, 'CONFIG'); }
async function refreshSession(): Promise<Session | null> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const session = await readSession();
    if (!session) return null;
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: session.refresh_token }) });
      if (!response.ok) { await clearSession(); return null; }
      const next = await response.json() as Session;
      await writeSession(next);
      return next;
    } catch { return null; }
  })();
  try { return await refreshing; } finally { refreshing = null; }
}
async function validSession(forceRefresh = false): Promise<Session | null> {
  const session = await readSession();
  if (!session) return null;
  if (forceRefresh || session.expires_at * 1000 < Date.now() + 45_000) return refreshSession();
  return session;
}
async function request<T>(path: string, init: RequestInit = {}, authenticated = true, retry = true, expectedUserId?: string): Promise<T> {
  configured();
  const session = authenticated ? await validSession() : null;
  if (authenticated && !session) throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
  if (expectedUserId && (!session?.user.id || !queueBelongsTo(expectedUserId, session.user.id))) throw new ApiError('Queued work belongs to a different employee. Sign in as its owner to synchronize it.', 403, 'QUEUE_OWNER_MISMATCH');
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (session) headers.set('Authorization', `Bearer ${session.access_token}`);
  let response: Response;
  try { response = await fetch(`${API_URL}${path}`, { ...init, headers }); }
  catch { throw new ApiError('Could not reach the server. Check connectivity and try again.', 0, 'NETWORK'); }
  if (response.status === 401 && authenticated && retry) {
    const renewed = await validSession(true);
    if (renewed) return request<T>(path, init, authenticated, false, expectedUserId);
  }
  if (!response.ok) {
    const contentType = response.headers.get('content-type') ?? '';
    const body = contentType.includes('application/json')
      ? await response.json().catch(() => null) as Partial<ApiErrorBody> | null
      : null;
    throw new ApiError(body?.message ?? `Request failed with status ${response.status}.`, response.status, body?.error);
  }
  if (response.status === 204) return undefined as T;
  return await response.json() as T;
}
export const apiGet = <T>(path: string) => request<T>(path, { method: 'GET' });
export const apiPost = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) });
export const apiPostForUser = <T>(path: string, body: unknown, ownerId: string) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }, true, true, ownerId);
export const apiPatch = <T>(path: string, body: unknown) => request<T>(path, { method: 'PATCH', body: JSON.stringify(body) });
export const apiDelete = <T = void>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const apiDeleteForUser = <T = void>(path: string, body: unknown, ownerId: string) => request<T>(path, { method: 'DELETE', body: JSON.stringify(body) }, true, true, ownerId);
export const apiPublicPost = <T>(path: string, body: unknown) => request<T>(path, { method: 'POST', body: JSON.stringify(body) }, false);
export async function uploadPhoto(path: string, uri: string, expectedOwnerId: string, onProgress?: (progress: number) => void): Promise<{ photo_url: string }> {
  configured();
  let session = await validSession();
  if (!session) throw new ApiError('Your session has expired. Please sign in again.', 401, 'SESSION_EXPIRED');
  if (session.user.id !== expectedOwnerId) throw new ApiError('Queued work belongs to a different employee. Sign in as its owner to synchronize it.', 403, 'QUEUE_OWNER_MISMATCH');
  const send = (token: string) => new Promise<{ status: number; body: string }>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_URL}${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100)); };
    xhr.onerror = () => reject(new ApiError('Photo upload failed because the network is unavailable.', 0, 'NETWORK'));
    xhr.onload = () => resolve({ status: xhr.status, body: xhr.responseText });
    const name = uri.split('/').pop() ?? 'evidence.jpg';
    const extension = name.split('.').pop()?.toLowerCase();
    const type = extension === 'png' ? 'image/png' : extension === 'webp' ? 'image/webp' : 'image/jpeg';
    const data = new FormData();
    data.append('photo', { uri, name, type } as unknown as Blob);
    xhr.send(data);
  });
  let response = await send(session.access_token);
  if (response.status === 401) {
    session = await validSession(true);
    if (session?.user.id !== expectedOwnerId) throw new ApiError('Queued work belongs to a different employee. Sign in as its owner to synchronize it.', 403, 'QUEUE_OWNER_MISMATCH');
    if (session) response = await send(session.access_token);
  }
  const body = JSON.parse(response.body || '{}') as Partial<ApiErrorBody> & { photo_url?: string };
  if (response.status < 200 || response.status >= 300 || !body.photo_url) throw new ApiError(body.message ?? 'The proof photo could not be uploaded.', response.status, body.error);
  return { photo_url: body.photo_url };
}
