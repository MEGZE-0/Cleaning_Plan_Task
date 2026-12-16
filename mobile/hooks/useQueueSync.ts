import { AppState } from 'react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { useConnectivity } from './useConnectivity';
import { pendingCount, synchronizePendingScans, type SyncSummary } from '../services/scans';
export function useQueueSync() {
  const { user } = useAuth();
  const online = useConnectivity();
  const [count, setCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [lastResult, setLastResult] = useState<SyncSummary | null>(null);
  const [photoProgress, setPhotoProgress] = useState<{ scanId: string; percent: number } | null>(null);
  const active = useRef(false);
  const refreshCount = useCallback(async () => { if (!user) { setCount(0); return; } setCount(await pendingCount(user.id)); }, [user]);
  const syncNow = useCallback(async () => {
    if (!user || !online || active.current) return null;
    active.current = true; setSyncing(true);
    try { const result = await synchronizePendingScans(user.id, (scanId, percent) => setPhotoProgress({ scanId, percent })); setLastResult(result); return result; }
    finally { active.current = false; setSyncing(false); setPhotoProgress(null); await refreshCount(); }
  }, [user, online, refreshCount]);
  useEffect(() => { void refreshCount(); }, [refreshCount]);
  useEffect(() => {
    if (!user || !online) return;
    void syncNow();
    const timer = setInterval(() => { void syncNow(); }, 30_000);
    return () => clearInterval(timer);
  }, [user, online, syncNow]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active' && online) void syncNow(); });
    return () => subscription.remove();
  }, [online, syncNow]);
  return { online, count, syncing, lastResult, photoProgress, refreshCount, syncNow };
}
