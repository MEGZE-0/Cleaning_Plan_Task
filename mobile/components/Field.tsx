import { useState } from 'react';
import { Pressable, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../hooks/ThemeContext';
interface Props extends TextInputProps { label: string; error?: string; password?: boolean; }
export function Field({ label, error, password = false, secureTextEntry, style, ...props }: Props) {
  const { colors } = useTheme(); const [visible, setVisible] = useState(false); const secure = password ? !visible : secureTextEntry;
  return <View style={{ gap: 7 }}>
    <Text style={{ color: colors.text, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    <View style={{ flexDirection: 'row', alignItems: 'center', borderColor: error ? colors.danger : colors.border, borderWidth: 1, borderRadius: 12, backgroundColor: colors.surface, paddingHorizontal: 12 }}>
      <TextInput {...props} secureTextEntry={secure} autoCapitalize={props.autoCapitalize ?? 'none'} placeholderTextColor={colors.muted} style={[{ color: colors.text, minHeight: 48, flex: 1, fontSize: 15 }, style]} />
      {password && <Pressable accessibilityLabel={visible ? 'Hide password' : 'Show password'} onPress={() => setVisible((value) => !value)} hitSlop={10}><Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={19} color={colors.muted} /></Pressable>}
    </View>
    {error && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 12 }}>{error}</Text>}
  </View>;
}
