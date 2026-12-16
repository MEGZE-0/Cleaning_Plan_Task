import { ActivityIndicator, Pressable, StyleSheet, Text, type PressableProps, type ViewStyle } from 'react-native';
import { useTheme } from '../hooks/ThemeContext';
interface Props extends PressableProps { title: string; loading?: boolean; variant?: 'primary' | 'secondary' | 'danger'; }
export function Button({ title, loading = false, variant = 'primary', disabled, style, ...props }: Props) {
  const { colors, isDark } = useTheme();
  const background = variant === 'primary' ? colors.primary : variant === 'danger' ? colors.dangerSoft : colors.surfaceAlt;
  const foreground = variant === 'primary' ? (isDark ? '#073b37' : '#ffffff') : variant === 'danger' ? colors.danger : colors.text;
  const base: ViewStyle = { minHeight: 50, borderRadius: 14, backgroundColor: background, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, flexDirection: 'row', gap: 10 };
  return <Pressable accessibilityRole="button" disabled={disabled || loading} style={(state) => [base, { opacity: disabled || loading ? 0.65 : state.pressed ? 0.86 : 1 }, StyleSheet.flatten(typeof style === 'function' ? style(state) : style)]} {...props}>
    {loading ? <ActivityIndicator color={foreground} /> : <Text style={{ color: foreground, fontWeight: '700', fontSize: 15 }}>{title}</Text>}
  </Pressable>;
}
