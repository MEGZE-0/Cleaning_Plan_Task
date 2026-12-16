import { createClient } from '@supabase/supabase-js';
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const supabaseConfigured = Boolean(url && anonKey);
// Placeholder lets the login screen render with a useful setup message before configuration.
export const supabase = createClient(url || 'https://configuration-required.supabase.co', anonKey || 'configuration-required-anon-key', {
  auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, storage: window.localStorage },
});
