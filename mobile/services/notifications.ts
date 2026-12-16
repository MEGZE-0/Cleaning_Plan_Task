import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import type { NotificationResponse } from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { isExpoPushToken, isOverdueNotificationData, resolveExpoProjectId } from '../utils/pushAlerts';
import { apiDeleteForUser, apiPostForUser } from './api';

const REGISTRATION_KEY = 'cleaning-plan-overdue-push-registration-v1';
const DEVICE_ID_KEY = 'cleaning-plan-push-device-id-v1';
const CHANNEL_ID = 'overdue-alerts';

interface StoredRegistration { userId: string; token: string; }
interface ExpoPushRegistrationResponse { token: { id: string; user_id: string; expo_push_token: string; }; }

function projectId(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return resolveExpoProjectId(process.env.EXPO_PUBLIC_EAS_PROJECT_ID, extra?.eas?.projectId, Constants.easConfig?.projectId ?? undefined);
}

async function installationId(): Promise<string> {
  const saved = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (saved) return saved;
  const created = Crypto.randomUUID();
  await SecureStore.setItemAsync(DEVICE_ID_KEY, created, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  return created;
}

async function readRegistration(): Promise<StoredRegistration | null> {
  const raw = await SecureStore.getItemAsync(REGISTRATION_KEY);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<StoredRegistration>;
    if (typeof value.userId === 'string' && typeof value.token === 'string') return { userId: value.userId, token: value.token };
  } catch { /* A malformed local preference can be safely discarded. */ }
  await SecureStore.deleteItemAsync(REGISTRATION_KEY);
  return null;
}

export async function hasOverdueAlertsEnabled(userId: string): Promise<boolean> {
  return (await readRegistration())?.userId === userId;
}

export async function enableOverdueAlerts(userId: string): Promise<void> {
  if (Platform.OS === 'web') throw new Error('Push notifications are available in the native iOS and Android app only.');
  const easProjectId = projectId();
  if (!easProjectId) throw new Error('Set EXPO_PUBLIC_EAS_PROJECT_ID in mobile/.env after creating or linking the Expo EAS project.');

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Overdue cleaning alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#0f766e',
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') permission = await Notifications.requestPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Notification permission was not granted. Enable notifications in device settings to receive overdue alerts.');

  const token = (await Notifications.getExpoPushTokenAsync({ projectId: easProjectId })).data;
  if (!isExpoPushToken(token)) throw new Error('Expo returned an invalid push token. Try again later.');
  const deviceId = await installationId();
  await apiPostForUser<ExpoPushRegistrationResponse>('/notifications/push-token', { expo_push_token: token, device_id: deviceId }, userId);
  await SecureStore.setItemAsync(REGISTRATION_KEY, JSON.stringify({ userId, token } satisfies StoredRegistration), { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
}

export async function refreshOverdueAlertRegistration(userId: string): Promise<void> {
  const existing = await readRegistration();
  if (existing?.userId !== userId) return;
  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') return;
  // Re-fetching the Expo token keeps server state current after reinstall, permission changes or token rotation.
  await enableOverdueAlerts(userId);
}

export async function disableOverdueAlerts(userId?: string): Promise<void> {
  const existing = await readRegistration();
  if (!existing || (userId && existing.userId !== userId)) return;
  await apiDeleteForUser('/notifications/push-token', { expo_push_token: existing.token }, existing.userId);
  await SecureStore.deleteItemAsync(REGISTRATION_KEY);
}

export function installNotificationResponseHandler(): () => void {
  if (Platform.OS === 'web') return () => undefined;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  return () => Notifications.setNotificationHandler(null);
}

export function isOverdueAlertResponse(response: NotificationResponse): boolean {
  return isOverdueNotificationData(response.notification.request.content.data);
}

export function addOverdueAlertResponseListener(onOpen: (response: NotificationResponse) => void): { remove: () => void } {
  if (Platform.OS === 'web') return { remove: () => undefined };
  return Notifications.addNotificationResponseReceivedListener((response) => {
    if (isOverdueAlertResponse(response)) onOpen(response);
  });
}
