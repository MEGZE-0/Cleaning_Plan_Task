import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../components/Button';
import { Card, ScrollScreen } from '../components/Screen';
import { useAuth } from '../hooks/AuthContext';
import { useTheme } from '../hooks/ThemeContext';
import { useQueueSync } from '../hooks/useQueueSync';
import { defaultChecklist, pendingScans, queueScan } from '../services/scans';
import type { ScanChecklist } from '../types';
const checklistRows: Array<{ key: keyof ScanChecklist; label: string }> = [
  { key: 'floor_cleaned', label: 'Floor cleaned' }, { key: 'surfaces_cleaned', label: 'Surfaces cleaned' },
  { key: 'waste_removed', label: 'Waste removed' }, { key: 'supplies_replenished', label: 'Supplies replenished' },
  { key: 'final_inspection', label: 'Final inspection completed' },
];
export default function ScanConfirmScreen() {
  const params = useLocalSearchParams<{ qrToken?: string; roomName?: string; floor?: string; scannedAt?: string }>();
  const token = useMemo(() => Array.isArray(params.qrToken) ? params.qrToken[0] : params.qrToken ?? '', [params.qrToken]);
  const { user } = useAuth(); const { colors } = useTheme(); const queue = useQueueSync(); const router = useRouter();
  const [checklist, setChecklist] = useState<ScanChecklist>(defaultChecklist); const [photo, setPhoto] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const toggle = (key: keyof ScanChecklist) => setChecklist((value) => ({ ...value, [key]: !value[key] }));
  const choosePhoto = async (camera: boolean) => {
    try {
      const permission = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) { setError(camera ? 'Camera permission is needed to capture evidence.' : 'Photo-library permission is needed to attach evidence.'); return; }
      const result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.75, allowsEditing: true }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.75, allowsEditing: true });
      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.fileSize && asset.fileSize > 8 * 1024 * 1024) { setError('Proof images must be smaller than 8 MB.'); return; }
        if (asset.mimeType && !['image/jpeg', 'image/png', 'image/webp'].includes(asset.mimeType)) { setError('Choose a JPEG, PNG, or WEBP image.'); return; }
        setPhoto(asset.uri); setError('');
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The image could not be selected.'); }
  };
  const confirm = async () => {
    if (!user || !token) { setError('Scan a valid assigned room QR code first.'); return; }
    setBusy(true); setError('');
    try {
      const scanId = await queueScan({ ownerId: user.id, qrToken: token, scannedAt: params.scannedAt && !Array.isArray(params.scannedAt) ? params.scannedAt : new Date().toISOString(), checklist, photoUri: photo });
      await queue.refreshCount().catch(() => undefined);
      if (queue.online) { try { await queue.syncNow(); } catch { /* A saved scan remains queued for automatic retry. */ } }
      const queued = await pendingScans(user.id).catch(() => null);
      const saved = queued?.find((item) => item.scan_id === scanId);
      if (saved?.status === 'rejected') {
        Alert.alert('Scan needs review', saved.last_error ?? 'The server could not confirm this scan.');
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        if (saved?.status === 'photo_pending') {
          Alert.alert('Photo upload pending', 'The cleaning is confirmed. Your proof photo is saved on this device and will retry automatically.');
        } else if (!queued || saved) {
          Alert.alert('Scan saved on device', 'Your scan will sync automatically when connectivity is available.');
        } else {
          Alert.alert('Cleaning confirmed', photo ? 'Your cleaning and proof photo have synced.' : 'Your cleaning has synced.');
        }
      }
      router.replace('/(tabs)/history');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'The scan could not be saved.'); }
    finally { setBusy(false); }
  };
  return <ScrollScreen contentContainerStyle={{ padding: 20 }}><View style={{ gap: 18 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Pressable onPress={() => router.back()} accessibilityLabel="Back to scanner" style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-back" size={20} color={colors.text} /></Pressable><View style={{ gap: 3 }}><Text style={{ color: colors.primary, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>SCAN VERIFIED LOCALLY</Text><Text style={{ color: colors.text, fontWeight: '800', fontSize: 24 }}>Confirm cleaning</Text></View></View>
    <Card><Text style={{ color: colors.text, fontWeight: '800', fontSize: 20 }}>{params.roomName ?? 'Assigned room'}</Text><Text style={{ color: colors.muted }}>Floor {params.floor ?? '—'} · scanned {new Date(params.scannedAt ?? Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text><Text style={{ color: colors.muted, fontSize: 12, lineHeight: 18 }}>Your original scan time is preserved. Server confirmation happens when online.</Text></Card>
    <Card><View style={{ gap: 3 }}><Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Cleaning checklist</Text><Text style={{ color: colors.muted, fontSize: 12 }}>Optional · tap to complete any item</Text></View>{checklistRows.map(({ key, label }) => <Pressable key={key} onPress={() => toggle(key)} accessibilityRole="checkbox" accessibilityState={{ checked: checklist[key] }} style={{ flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 42 }}><Ionicons name={checklist[key] ? 'checkbox' : 'square-outline'} size={22} color={checklist[key] ? colors.primary : colors.muted} /><Text style={{ color: colors.text, fontSize: 14 }}>{label}</Text></Pressable>)}</Card>
    <Card><View style={{ gap: 3 }}><Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Proof photo</Text><Text style={{ color: colors.muted, fontSize: 12 }}>Optional · JPEG, PNG, or WEBP · up to 8 MB</Text></View>{photo ? <><Image source={{ uri: photo }} style={{ width: '100%', height: 190, borderRadius: 13, backgroundColor: colors.surfaceAlt }} resizeMode="cover" /><Pressable onPress={() => setPhoto(null)} style={{ alignSelf: 'flex-start', paddingVertical: 7 }}><Text style={{ color: colors.danger, fontWeight: '700' }}>Remove photo</Text></Pressable></> : <View style={{ flexDirection: 'row', gap: 10 }}><Button title="Take photo" variant="secondary" style={{ flex: 1 }} onPress={() => void choosePhoto(true)} /><Button title="Attach photo" variant="secondary" style={{ flex: 1 }} onPress={() => void choosePhoto(false)} /></View>}</Card>
    {error ? <Text accessibilityRole="alert" style={{ color: colors.danger, lineHeight: 20 }}>{error}</Text> : null}
    <Button title="Save cleaning record" loading={busy} onPress={() => void confirm()} />
    <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 12, lineHeight: 18 }}>The scan stays associated with your employee account. If you sign out, it will only sync after you sign back in as the same employee.</Text>
  </View></ScrollScreen>;
}
