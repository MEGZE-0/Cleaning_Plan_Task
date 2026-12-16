import 'react-native-gesture-handler';
import 'react-native-reanimated';
import { useEffect, useRef } from 'react';
import { Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import type { NotificationResponse } from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../hooks/AuthContext';
import { ThemeProvider, useTheme } from '../hooks/ThemeContext';
import { getDatabase } from '../storage/database';
import { addOverdueAlertResponseListener, installNotificationResponseHandler, isOverdueAlertResponse, refreshOverdueAlertRegistration } from '../services/notifications';
function RootStack() {
  const { colors, isDark } = useTheme();
  const { session } = useAuth();
  const router = useRouter();
  const handledNotification = useRef<string | null>(null);
  useEffect(() => { void getDatabase().catch((error) => console.error('Encrypted local queue could not initialize', error)); }, []);
  useEffect(() => installNotificationResponseHandler(), []);
  useEffect(() => {
    if (!session?.user.id) return;
    void refreshOverdueAlertRegistration(session.user.id).catch(() => undefined);
  }, [session?.user.id]);
  useEffect(() => {
    const openIfOverdue = (response: NotificationResponse) => {
      if (!session?.user.id || !isOverdueAlertResponse(response)) return;
      const identifier = response.notification.request.identifier;
      if (handledNotification.current === identifier) return;
      handledNotification.current = identifier;
      router.push('/(tabs)/rooms');
    };
    const listener = addOverdueAlertResponseListener(openIfOverdue);
    let active = true;
    void Notifications.getLastNotificationResponseAsync()
      .then((response) => { if (active && response) openIfOverdue(response); })
      .catch(() => undefined);
    return () => { active = false; listener.remove(); };
  }, [session?.user.id, router]);
  return <><StatusBar style={isDark ? 'light' : 'dark'} /><Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}><Stack.Screen name="index" /><Stack.Screen name="(auth)" /><Stack.Screen name="(tabs)" /><Stack.Screen name="scan-confirm" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} /><Stack.Screen name="reset-password" /></Stack></>;
}
export default function RootLayout() { return <GestureHandlerRootView style={{ flex:  1 }}><SafeAreaProvider><ThemeProvider><AuthProvider><RootStack /></AuthProvider></ThemeProvider></SafeAreaProvider></GestureHandlerRootView>; }
