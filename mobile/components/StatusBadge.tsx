import { Text, View } from 'react-native';
import { useTheme } from '../hooks/ThemeContext';
import type { RoomStatus } from '../types';
const labels: Record<RoomStatus, string> = { due: 'Due', done: 'Done', overdue: 'Overdue' };
export function StatusBadge({ status }: { status: RoomStatus }) {
  const { colors } = useTheme();
  const theme = status === 'done' ? [colors.successSoft, colors.success] : status === 'overdue' ? [colors.dangerSoft, colors.danger] : [colors.warningSoft, colors.warning];
  return <View style={{ backgroundColor: theme[0], paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}><Text style={{ color: theme[1], fontWeight: '700', fontSize: 12 }}>{labels[status]}</Text></View>;
}
