import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, ShieldCheck } from 'lucide-react';
import { supabase } from '../services/supabase';
import { useAuth } from '../hooks/AuthContext';
import { Button, Field } from '../components/ui';
const schema = z.object({ email: z.string().email('Enter a valid email address.'), password: z.string().min(1, 'Enter your password.') });
type FormData = z.infer<typeof schema>;
export function LoginPage({ configured }: { configured: boolean }) {
  const navigate = useNavigate(); const location = useLocation(); const { profile } = useAuth();
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({ resolver: zodResolver(schema) });
  useEffect(() => { if (profile?.role === 'admin') navigate('/', { replace: true }); }, [profile, navigate]);
  const submit = handleSubmit(async (values) => {
    if (!configured) { setError('Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY before signing in.'); return; }
    setBusy(true); setError('');
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: values.email, password: values.password });
      if (signInError) throw new Error('Email or password is incorrect.');
      const session = (await supabase.auth.getSession()).data.session;
      if (!session?.access_token) throw new Error('Supabase Auth did not return an access token.');
      const apiUrl = ((import.meta.env.VITE_API_URL as string | undefined) || '/api').replace(/\/$/, '');
      const response = await fetch(`${apiUrl}/auth/me`, { headers: { Authorization: `Bearer ${session.access_token}` } });
      const body = await response.json().catch(() => null) as { user?: { role: string } } | null;
      if (!response.ok || body?.user?.role !== 'admin') { await supabase.auth.signOut({ scope: 'local' }); throw new Error('This account does not have administrator access.'); }
      navigate((location.state as { from?: { pathname?: string } } | null)?.from?.pathname ?? '/', { replace: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The administrator sign-in could not be completed.');
    } finally { setBusy(false); }
  });
  return <div className="grid min-h-screen bg-white dark:bg-slate-950 lg:grid-cols-[1fr_1fr]"><div className="hidden flex-col justify-between bg-slate-950 p-12 text-white lg:flex"><div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-500"><Building2 className="h-6 w-6 text-slate-950" /></div><div><p className="font-bold">CleanOps</p><p className="text-xs text-slate-400">Cleaning Plan Manager</p></div></div><div className="max-w-xl"><p className="mb-4 text-xs font-bold uppercase tracking-[.2em] text-teal-300">FACILITY OPERATIONS</p><h1 className="text-4xl font-bold leading-tight">A clearer view of every clean.</h1><p className="mt-4 max-w-lg leading-7 text-slate-300">Coordinate scheduled work, review verified proof, and keep a reliable audit trail across your facilities.</p><div className="mt-8 flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-4"><ShieldCheck className="h-5 w-5 text-teal-300" /><p className="text-sm text-slate-300">Administrator access is checked against the trusted profile role.</p></div></div><p className="text-xs text-slate-500">Secure operations console · Supabase Auth</p></div><div className="flex items-center justify-center px-5 py-12"><div className="w-full max-w-md"><div className="mb-9 lg:hidden"><div className="mb-5 flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-700 text-white"><Building2 className="h-6 w-6" /></div><p className="text-xs font-bold uppercase tracking-[.16em] text-teal-700 dark:text-teal-300">CLEANING PLAN MANAGER</p></div><p className="text-sm font-semibold text-teal-700 dark:text-teal-300">ADMINISTRATOR PORTAL</p><h2 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Welcome back</h2><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Sign in to manage rooms, schedules, and proof records.</p>{!configured && <div role="alert" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Supabase is not configured. Copy `dashboard/.env.example` to `.env` and fill in your project URL and public anon key.</div>}<form onSubmit={(event) => { void submit(event); }} className="mt-7 space-y-4"><Field label="Email address" type="email" autoComplete="email" placeholder="admin@company.com" {...register('email')} error={errors.email?.message} /><Field label="Password" type="password" autoComplete="current-password" placeholder="Your password" {...register('password')} error={errors.password?.message} />{error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/40 dark:text-red-300">{error}</p>}<Button type="submit" disabled={busy || !configured} className="w-full">{busy ? 'Signing in…' : <>Sign in to dashboard <ArrowRight className="h-4 w-4" /></>}</Button></form><p className="mt-6 text-center text-xs text-slate-500">Only administrator accounts can access this dashboard.</p></div></div></div>;
}
