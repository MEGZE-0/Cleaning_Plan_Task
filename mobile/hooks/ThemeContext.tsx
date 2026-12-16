import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { palette, type ThemeColors } from '../constants/theme';
export type ThemePreference = 'system' | 'light' | 'dark';
interface ThemeState { preference: ThemePreference; colors: ThemeColors; isDark: boolean; setPreference: (value: ThemePreference) => void; }
const Context = createContext<ThemeState | null>(null);
const STORAGE_KEY = 'cleaning-plan.theme.v1';
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');
  useEffect(() => { void SecureStore.getItemAsync(STORAGE_KEY).then((value) => { if (value === 'light' || value === 'dark' || value === 'system') setPreferenceState(value); }).catch(() => undefined); }, []);
  const setPreference = (value: ThemePreference) => { setPreferenceState(value); void SecureStore.setItemAsync(STORAGE_KEY, value); };
  const isDark = preference === 'system' ? system === 'dark' : preference === 'dark';
  const value = useMemo(() => ({ preference, isDark, colors: isDark ? palette.dark : palette.light, setPreference }), [preference, isDark]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useTheme(): ThemeState { const context = useContext(Context); if (!context) throw new Error('useTheme must be used inside ThemeProvider'); return context; }
