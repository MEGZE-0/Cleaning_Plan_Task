import { ActivityIndicator, Text, View } from 'react-native';
import { useTheme } from '../hooks/ThemeContext';
export function LoadingState({ label = 'Loading…' }: { label?: string }) { const { colors } = useTheme(); return <View style={{ minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12 }}><ActivityIndicator color={colors.primary} size="large" /><Text style={{ color: colors.muted }}>{label}</Text></View>; }
