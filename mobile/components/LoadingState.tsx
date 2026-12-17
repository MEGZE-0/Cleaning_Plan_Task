import { ActivityIndicator, Text, View } from 'react-native';
import { useTheme } from '../hooks/ThemeContext';
import { Card } from './Screen';
export function LoadingState({ label = 'Loading…' }: { label?: string }) { const { colors } = useTheme(); return <View style={{ minHeight: 180, alignItems: 'center', justifyContent: 'center', gap: 12 }}><ActivityIndicator color={colors.primary} size="large" /><Text style={{ color: colors.muted }}>{label}</Text></View>; }

export function RoomListSkeleton() {
  const { colors } = useTheme();
  const block = { backgroundColor: colors.surfaceAlt, borderRadius: 6 };
  return <View accessible accessibilityLabel="Loading assigned rooms" accessibilityState={{ busy: true }} style={{ gap: 13 }}>
    {[0, 1, 2].map((index) => <Card key={index}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={[block, { width: '52%', height: 20 }]} />
        <View style={[block, { width: 58, height: 20 }]} />
      </View>
      <View style={[block, { width: '23%', height: 12 }]} />
      <View style={[block, { width: '72%', height: 14 }]} />
    </Card>)}
  </View>;
}
