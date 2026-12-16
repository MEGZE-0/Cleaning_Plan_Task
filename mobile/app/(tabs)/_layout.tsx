import { Tabs, Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LoadingState } from '../../components/LoadingState';
import { Screen } from '../../components/Screen';
import { useAuth } from '../../hooks/AuthContext';
import { useTheme } from '../../hooks/ThemeContext';
export default function TabsLayout() {
  const { user, loading } = useAuth(); const { colors } = useTheme();
  if (loading) return <Screen><LoadingState /></Screen>;
  if (!user) return <Redirect href="/(auth)/login" />;
  return <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.primary, tabBarInactiveTintColor: colors.muted, tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 66, paddingTop: 7, paddingBottom: 8 }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
    <Tabs.Screen name="rooms" options={{ title: 'Rooms', tabBarIcon: ({ color, size }) => <Ionicons name="business-outline" size={size} color={String(color ?? colors.primary)} /> }} />
    <Tabs.Screen name="scan" options={{ title: 'Scan', tabBarIcon: ({ color, size }) => <Ionicons name="scan-outline" size={size} color={String(color ?? colors.primary)} /> }} />
    <Tabs.Screen name="history" options={{ title: 'History', tabBarIcon: ({ color, size }) => <Ionicons name="time-outline" size={size} color={String(color ?? colors.primary)} /> }} />
    <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={String(color ?? colors.primary)} /> }} />
  </Tabs>;
}
