import { ScrollView, View, type ScrollViewProps, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../hooks/ThemeContext';
export function Screen({ children, style, ...props }: ViewProps) { const { colors } = useTheme(); return <SafeAreaView style={[{ flex: 1, backgroundColor: colors.background }, style]}>{children}</SafeAreaView>; }
export function ScrollScreen({ children, contentContainerStyle, ...props }: ScrollViewProps) { const { colors } = useTheme(); return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[{ padding: 20, gap: 16, flexGrow: 1 }, contentContainerStyle]} {...props}>{children}</ScrollView></SafeAreaView>; }
export function Card({ children, style, ...props }: ViewProps) { const { colors } = useTheme(); return <View style={[{ backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 }, style]} {...props}>{children}</View>; }
