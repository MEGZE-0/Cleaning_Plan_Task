import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../services/api';
import { currentUser, signIn as signInService, signOut as signOutService, signUp as signUpService, type AuthResponse } from '../services/auth';
import { readSession, writeSession } from '../storage/session';
import { disableOverdueAlerts } from '../services/notifications';
import type { Session, UserProfile } from '../types';

interface AuthState { user: UserProfile | null; session: Session | null; loading: boolean; signIn: (email: string, password: string) => Promise<void>; signUp: (name: string, email: string, password: string) => Promise<AuthResponse>; signOut: () => Promise<void>; refreshProfile: () => Promise<void>; }
const Context = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const signOut = useCallback(async () => {
    if (user?.id) await disableOverdueAlerts(user.id).catch(() => undefined);
    await signOutService(); setSession(null); setUser(null);
  }, [user?.id]);
  const refreshProfile = useCallback(async () => {
    const profile = await currentUser();
    setUser(profile);
    const stored = await readSession();
    if (stored) { setSession(stored); await writeSession({ ...stored, user: profile }); }
  }, []);
  useEffect(() => {
    let active = true;
    void (async () => {
      const stored = await readSession();
      if (!active) return;
      if (!stored) { setLoading(false); return; }
      setSession(stored); setUser(stored.user);
      try { await refreshProfile(); }
      catch (error) {
        const newest = await readSession();
        if (!newest && active) { setSession(null); setUser(null); }
        else if (stored.expires_at * 1000 <= Date.now() && active) { await signOutService(); setSession(null); setUser(null); }
        else if (error instanceof ApiError && error.status === 401 && active) { await signOutService(); setSession(null); setUser(null); }
        // A still-valid cached session can open cached rooms while the device is offline.
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [refreshProfile]);
  useEffect(() => {
    if (!session) return;
    const delay = Math.max(1000, session.expires_at * 1000 - Date.now());
    const timer = setTimeout(() => { void refreshProfile().catch(() => { void signOut(); }); }, Math.min(delay, 2_147_000_000));
    return () => clearTimeout(timer);
  }, [session, refreshProfile, signOut]);
  const signIn = useCallback(async (email: string, password: string) => {
    const next = await signInService(email, password);
    setSession(next); setUser(next.user);
  }, []);
  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const result = await signUpService(name, email, password);
    if (result.access_token && result.refresh_token && result.expires_at) {
      const next: Session = { access_token: result.access_token, refresh_token: result.refresh_token, expires_at: result.expires_at, user: result.user };
      setSession(next); setUser(next.user);
    }
    return result;
  }, []);
  const value = useMemo(() => ({ user, session, loading, signIn, signUp, signOut, refreshProfile }), [user, session, loading, signIn, signUp, signOut, refreshProfile]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth(): AuthState { const context = useContext(Context); if (!context) throw new Error('useAuth must be used inside AuthProvider'); return context; }
