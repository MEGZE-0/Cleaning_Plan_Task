import * as SecureStore from 'expo-secure-store';
import type { Session } from '../types';

const SESSION_KEY = 'cleaning-plan.session.v1';
const SESSION_OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export async function readSession(): Promise<Session | null> {
  const value = await SecureStore.getItemAsync(SESSION_KEY, SESSION_OPTIONS);
  if (!value) return null;
  try {
    const parsed = JSON.parse(value) as Session;
    if (!parsed.access_token || !parsed.refresh_token || !parsed.user?.id || !parsed.expires_at) { await clearSession(); return null; }
    return parsed;
  } catch { await clearSession(); return null; }
}
export async function writeSession(session: Session): Promise<void> { await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session), SESSION_OPTIONS); }
export async function clearSession(): Promise<void> { await SecureStore.deleteItemAsync(SESSION_KEY, SESSION_OPTIONS); }
