import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/ThemeContext';
export function EmptyState({ title, message }: { title: string; message: string }) { const { colors } = useTheme(); return <View style={{ alignItems: 'center', padding: 30, gap: 10 }}><Ionicons name="file-tray-outline" size={32} color={colors.muted} /><Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{title}</Text><Text style={{ color: colors.muted, textAlign: 'center', lineHeight: 21 }}>{message}</Text></View>; }
