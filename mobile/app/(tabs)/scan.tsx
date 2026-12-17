import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/AuthContext';
import { useConnectivity } from '../../hooks/useConnectivity';
import { useTheme } from '../../hooks/ThemeContext';
import { cachedRoomForToken, loadRooms } from '../../services/rooms';
import { parseQrToken } from '../../utils/qr';
import { Button } from '../../components/Button';
import { Screen } from '../../components/Screen';
import { ConnectivityPill } from '../../components/ConnectivityPill';
export default function ScanScreen() {
  const { user } = useAuth(); const { colors } = useTheme(); const online = useConnectivity(); const router = useRouter();
  const [permission, requestPermission] = useCameraPermissions(); const [flash, setFlash] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [focused, setFocused] = useState(false);
  const locked = useRef(false);
  useEffect(() => { if (!user) return; void loadRooms(user.id).catch(() => undefined); }, [user]);
  const reset = useCallback(() => { locked.current = false; setBusy(false); setMessage(''); }, []);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const scan = useCallback(async ({ data }: { data: string }) => {
    if (locked.current || !user) return;
    locked.current = true; setBusy(true);
    const scannedAt = new Date().toISOString();
    try {
      const token = parseQrToken(data);
      if (!token) {
        setMessage('This QR code is not a valid Cleaning Plan room token.');
        return;
      }
      let room = await cachedRoomForToken(user.id, token);
      if (!room && online) {
        await loadRooms(user.id).catch(() => undefined);
        room = await cachedRoomForToken(user.id, token);
      }
      if (!room) {
        setMessage(online ? 'This QR code is invalid or the room is not assigned to you.' : 'This room is not in your secure offline cache. Connect once to refresh assigned rooms.');
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      router.push({ pathname: '/scan-confirm', params: { qrToken: token, roomName: room.name, floor: room.floor, scannedAt } });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'The secure room cache could not be opened.');
    } finally {
      setTimeout(reset, 2400);
    }
  }, [online, reset, router, user]);
  if (!permission) return <Screen><View style={{ flex: 1, justifyContent: 'center', padding: 24 }}><Text style={{ color: colors.muted }}>Checking camera permission…</Text></View></Screen>;
  if (!permission.granted) return <Screen><View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16 }}><Text style={{ color: colors.text, fontSize: 25, fontWeight: '800' }}>Camera access needed</Text><Text style={{ color: colors.muted, lineHeight: 22 }}>Cleaning is confirmed only by scanning an assigned room's QR code. Camera access is used for that scan.</Text><Button title="Allow camera access" onPress={() => void requestPermission()} /></View></Screen>;
  return <Screen><View style={{ flex: 1, padding: 20, gap: 18 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}><View style={{ gap: 4 }}><Text style={{ color: colors.primary, fontWeight: '800', letterSpacing: 1, fontSize: 12 }}>SCAN TO CONFIRM</Text><Text style={{ color: colors.text, fontWeight: '800', fontSize: 24 }}>Room QR code</Text></View><ConnectivityPill online={online} syncing={false} count={0} /></View>
    <View style={{ flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: '#0b1718', minHeight: 360 }}>{focused && <CameraView style={{ flex: 1 }} facing="back" enableTorch={flash} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={busy ? undefined : scan} />}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 238, height: 238, borderColor: '#5eead4', borderWidth: 3, borderRadius: 24, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="scan-outline" size={28} color="#5eead4" /></View></View>
      <Pressable accessibilityLabel={flash ? 'Turn flashlight off' : 'Turn flashlight on'} onPress={() => setFlash((value) => !value)} style={{ position: 'absolute', right: 16, top: 16, width: 48, height: 48, backgroundColor: '#0b1718cc', borderRadius: 16, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={flash ? 'flash-off-outline' : 'flash-outline'} size={21} color="#fff" /></Pressable>
    </View>
    <View style={{ alignItems: 'center', gap: 7, paddingBottom: 8 }}><Text style={{ color: message ? colors.danger : colors.text, fontWeight: '700', fontSize: 16 }}>{message || (busy ? 'Checking assigned room…' : 'Center the QR code in the frame')}</Text><Text style={{ color: colors.muted, fontSize: 13, textAlign: 'center' }}>Scan the room label after cleaning. If offline, a locally cached assigned room is required.</Text></View>
  </View></Screen>;
}
