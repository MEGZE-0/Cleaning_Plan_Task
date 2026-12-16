import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
export type ThemeMode = 'light' | 'dark';
interface ThemeContextValue { mode: ThemeMode; toggle: () => void; setMode: (mode: ThemeMode) => void; }
const KEY = 'cleaning-plan-theme';
const Context = createContext<ThemeContextValue | null>(null);
function storedMode(): ThemeMode { const saved = localStorage.getItem(KEY); if (saved === 'light' || saved === 'dark') return saved; return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>(storedMode);
  useEffect(() => { document.documentElement.classList.toggle('dark', mode === 'dark'); localStorage.setItem(KEY, mode); }, [mode]);
  const toggle = useCallback(() => setMode((value) => value === 'dark' ? 'light' : 'dark'), []);
  const value = useMemo(() => ({ mode, toggle, setMode }), [mode, toggle]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useThemeMode(): ThemeContextValue { const value = useContext(Context); if (!value) throw new Error('useThemeMode must be used inside ThemeProvider'); return value; }
