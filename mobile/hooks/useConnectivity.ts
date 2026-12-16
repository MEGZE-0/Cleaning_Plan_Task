import { useEffect, useState } from 'react';
import * as Network from 'expo-network';
export function useConnectivity(): boolean {
  const [online, setOnline] = useState(false);
  useEffect(() => {
    let alive = true;
    void Network.getNetworkStateAsync().then((state) => { if (alive) setOnline(state.isConnected === true && state.isInternetReachable !== false); }).catch(() => { if (alive) setOnline(false); });
    const subscription = Network.addNetworkStateListener((state) => setOnline(state.isConnected === true && state.isInternetReachable !== false));
    return () => { alive = false; subscription.remove(); };
  }, []);
  return online;
}
