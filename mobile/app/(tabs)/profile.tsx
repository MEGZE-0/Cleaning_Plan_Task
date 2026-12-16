import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../components/Button';
import { Card, ScrollScreen } from '../../components/Screen';
import { ConnectivityPill } from '../../components/ConnectivityPill';
import { useAuth } from '../../hooks/AuthContext';
import { useQueueSync } from '../../hooks/useQueueSync';
import { useTheme, type ThemePreference } from '../../hooks/ThemeContext';
import { disableOverdueAlerts, enableOverdueAlerts, hasOverdueAlertsEnabled } from '../../services/notifications';

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const queue = useQueueSync();
  const { colors, preference, setPreference, isDark } = useTheme();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [alertsBusy, setAlertsBusy] = useState(false);
  const [alertsEnabled, setAlertsEnabled] = useState<boolean | null>(null);
  const [alertMessage, setAlertMessage] = useState('');
  const [alertError, setAlertError] = useState(false);

  useEffect(() => {
    let active = true;
    setAlertsEnabled(null);
    if (!user?.id) { setAlertsEnabled(false); return () => { active = false; }; }
    void hasOverdueAlertsEnabled(user.id).then((enabled) => { if (active) setAlertsEnabled(enabled); }).catch(() => { if (active) setAlertsEnabled(false); });
    return () => { active = false; };
  }, [user?.id]);

  const logout = () => Alert.alert('Sign out?', 'Your offline scans stay encrypted on this device and only sync after the same employee signs back in.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Sign out', style: 'destructive', onPress: () => { void (async () => {
      setBusy(true);
      await signOut();
      setBusy(false);
      router.replace('/(auth)/login');
    })(); } },
  ]);

  const toggleAlerts = async () => {
    if (!user?.id) return;
    setAlertsBusy(true);
    setAlertMessage('');
    setAlertError(false);
    try {
      if (alertsEnabled) {
        await disableOverdueAlerts(user.id);
        setAlertsEnabled(false);
        setAlertMessage('Overdue alerts are disabled on this device.');
      } else {
        await enableOverdueAlerts(user.id);
        setAlertsEnabled(true);
        setAlertMessage('This device will receive alerts when an assigned cleaning window is missed.');
      }
    } catch (error) {
      setAlertError(true);
      setAlertMessage(error instanceof Error ? error.message : 'Notification settings could not be updated.');
    } finally {
      setAlertsBusy(false);
    }
  };

  const preferences: Array<{ value: ThemePreference; label: string }> = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];

  return <ScrollScreen>
    <View style={{ gap: 5 }}>
      <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>ACCOUNT</Text>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 28 }}>Profile</Text>
    </View>

    <Card>
      <View style={{ width: 58, height: 58, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.primary, fontSize: 23, fontWeight: '800' }}>{user?.name?.slice(0, 1).toUpperCase() ?? 'S'}</Text>
      </View>
      <View style={{ gap: 3 }}>
        <Text style={{ color: colors.text, fontSize: 19, fontWeight: '800' }}>{user?.name}</Text>
        <Text style={{ color: colors.muted }}>{user?.email}</Text>
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted }}>Account role</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{user?.role === 'staff' ? 'Cleaning staff' : 'Administrator'}</Text>
      </View>
    </Card>

    <Card>
      <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Sync status</Text>
      <ConnectivityPill online={queue.online} syncing={queue.syncing} count={queue.count} />
      {queue.photoProgress && <View style={{ gap: 7 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.muted, fontSize: 12 }}>Uploading proof photo</Text>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: 12 }}>{queue.photoProgress.percent}%</Text>
        </View>
        <View style={{ height: 6, backgroundColor: colors.surfaceAlt, borderRadius: 999, overflow: 'hidden' }}>
          <View style={{ width: `${queue.photoProgress.percent}%`, height: 6, backgroundColor: colors.primary }} />
        </View>
      </View>}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ color: colors.muted }}>Pending sync items</Text>
        <Text style={{ color: colors.text, fontWeight: '700' }}>{queue.count}</Text>
      </View>
      <Button title={queue.online ? 'Sync now' : 'Waiting for internet'} variant="secondary" disabled={!queue.online || queue.syncing || queue.count === 0} loading={queue.syncing} onPress={() => void queue.syncNow()} />
    </Card>

    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="notifications-outline" size={20} color={colors.primary} />
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Overdue alerts</Text>
      </View>
      <Text style={{ color: colors.muted, lineHeight: 20 }}>
        Get a device notification when an assigned room passes its cleaning window without a confirmed scan. You can turn alerts off at any time.
      </Text>
      {alertsEnabled === null && <ActivityIndicator color={colors.primary} />}
      <Button
        title={alertsEnabled ? 'Disable overdue alerts' : 'Enable overdue alerts'}
        variant={alertsEnabled ? 'secondary' : 'primary'}
        disabled={alertsEnabled === null || !user?.id}
        loading={alertsBusy}
        onPress={() => void toggleAlerts()}
      />
      {alertMessage ? <Text accessibilityRole="alert" style={{ color: alertError ? colors.danger : colors.muted, fontSize: 12, lineHeight: 18 }}>{alertMessage}</Text> : null}
    </Card>

    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name={isDark ? 'moon-outline' : 'sunny-outline'} size={20} color={colors.primary} />
        <Text style={{ color: colors.text, fontWeight: '800', fontSize: 16 }}>Appearance</Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {preferences.map((item) => <Pressable key={item.value} onPress={() => setPreference(item.value)} style={{ flex: 1, backgroundColor: preference === item.value ? colors.primary : colors.surfaceAlt, paddingVertical: 11, alignItems: 'center', borderRadius: 11 }}>
          <Text style={{ color: preference === item.value ? (isDark ? '#073b37' : '#fff') : colors.text, fontWeight: '700', fontSize: 12 }}>{item.label}</Text>
        </Pressable>)}
      </View>
    </Card>

    <Button title="Sign out" variant="danger" loading={busy} onPress={logout} />
  </ScrollScreen>;
}
