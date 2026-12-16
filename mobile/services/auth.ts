import type { Session, UserProfile } from '../types';
import { ApiError, apiGet, apiPublicPost } from './api';
import { clearSession, writeSession } from '../storage/session';

export interface AuthResponse extends Partial<Session> { user: UserProfile; needs_email_confirmation?: boolean; message?: string; }
export async function signIn(email: string, password: string): Promise<Session> {
  const result = await apiPublicPost<Session>('/auth/login', { email, password });
  if (!result.access_token || !result.refresh_token) throw new ApiError('The server did not return an authenticated session.', 502);
  await writeSession(result);
  return result;
}
export async function signUp(name: string, email: string, password: string): Promise<AuthResponse> {
  const result = await apiPublicPost<AuthResponse>('/auth/register', { name, email, password });
  if (result.access_token && result.refresh_token && result.expires_at) await writeSession(result as Session);
  return result;
}
export async function requestPasswordReset(email: string): Promise<void> { await apiPublicPost('/auth/forgot-password', { email }); }
export async function completePasswordReset(accessToken: string, refreshToken: string, password: string): Promise<void> {
  await apiPublicPost('/auth/complete-password-reset', { access_token: accessToken, refresh_token: refreshToken, password });
}
export async function currentUser(): Promise<UserProfile> { const result = await apiGet<{ user: UserProfile }>('/auth/me'); return result.user; }
export async function signOut(): Promise<void> { await clearSession(); }
