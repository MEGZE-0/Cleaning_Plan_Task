import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { UserProfile } from '../types';
import { get } from '../services/api';
import { supabase, supabaseConfigured } from '../services/supabase';
import { isAdministrator } from '../utils/authorization';
interface AuthState { profile: UserProfile | null; loading: boolean; configured: boolean; signOut: () => Promise<void>; verifyProfile: () => Promise<UserProfile>; }
const Context = createContext<AuthState | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<UserProfile | null>(null); const [loading, setLoading] = useState(true);
  const verifyProfile = useCallback(async () => {
    const result = await get<{ user: UserProfile }>('/auth/me');
    if (!isAdministrator(result.user)) { await supabase.auth.signOut({ scope: 'local' }); setProfile(null); throw new Error('This console is restricted to administrator accounts.'); }
    setProfile(result.user); return result.user;
  }, []);
  useEffect(() => {
    let mounted = true;
    const hydrate = async (session: Session | null) => {
      if (!mounted) return;
      if (!session) { setProfile(null); setLoading(false); return; }
      try { await verifyProfile(); } catch { if (mounted) setProfile(null); }
      finally { if (mounted) setLoading(false); }
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => { setTimeout(() => { void hydrate(session); }, 0); });
    void supabase.auth.getSession().then(({ data }) => hydrate(data.session)).catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, [verifyProfile]);
  const signOut = useCallback(async () => { await supabase.auth.signOut(); setProfile(null); }, []);
  const value = useMemo(() => ({ profile, loading, configured: supabaseConfigured, signOut, verifyProfile }), [profile, loading, signOut, verifyProfile]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useAuth(): AuthState { const value = useContext(Context); if (!value) throw new Error('useAuth must be used within AuthProvider'); return value; }
