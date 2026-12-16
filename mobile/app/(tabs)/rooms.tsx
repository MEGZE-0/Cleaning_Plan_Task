import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../hooks/AuthContext';
import { useTheme } from '../../hooks/ThemeContext';
import { useQueueSync } from '../../hooks/useQueueSync';
import { loadRooms } from '../../services/rooms';
import type { AssignedRoom, RoomStatus, RoomListResponse } from '../../types';
import { filterAssignedRooms } from '../../utils/roomFilters';
import { Card } from '../../components/Screen';
import { StatusBadge } from '../../components/StatusBadge';
import { ConnectivityPill } from '../../components/ConnectivityPill';
import { EmptyState } from '../../components/EmptyState';
import { LoadingState } from '../../components/LoadingState';
const filters: Array<{ id: 'all' | RoomStatus; label: string }> = [{ id: 'all', label: 'All' }, { id: 'due', label: 'Due' }, { id: 'done', label: 'Done' }, { id: 'overdue', label: 'Overdue' }];
export default function RoomsScreen() {
  const { user } = useAuth(); const { colors } = useTheme(); const queue = useQueueSync();
  const [response, setResponse] = useState<RoomListResponse | null>(null); const [loading, setLoading] = useState(true); const [refreshing, setRefreshing] = useState(false); const [error, setError] = useState('');
  const [search, setSearch] = useState(''); const [floor, setFloor] = useState('All floors'); const [status, setStatus] = useState<'all' | RoomStatus>('all');
  const fetchRooms = useCallback(async (pull = false) => { if (!user) return; if (pull) setRefreshing(true); else setLoading(true); setError(''); try { setResponse(await loadRooms(user.id)); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Rooms could not be loaded.'); } finally { setLoading(false); setRefreshing(false); } }, [user]);
  useFocusEffect(useCallback(() => { void fetchRooms(); }, [fetchRooms]));
  const floors = useMemo(() => ['All floors', ...new Set((response?.rooms ?? []).map((room) => room.floor))], [response]);
  const filtered = useMemo(() => filterAssignedRooms(response?.rooms ?? [], { search, floor, status }), [response, search, floor, status]);
  const today = response?.date ? new Date(`${response.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }) : new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  return <View style={{ flex: 1, backgroundColor: colors.background }}>
    <FlatList data={filtered} keyExtractor={(item) => `${item.schedule_id}-${item.id}`} contentContainerStyle={{ padding: 18, paddingBottom: 28, gap: 13 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void fetchRooms(true)} tintColor={colors.primary} />}
      ListHeaderComponent={<View style={{ gap: 16, marginBottom: 4 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}><View style={{ gap: 5 }}><Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12, letterSpacing: 1 }}>MY WORK</Text><Text style={{ color: colors.text, fontSize: 28, fontWeight: '800' }}>Today's rooms</Text><Text style={{ color: colors.muted, fontSize: 14 }}>{today}</Text></View><Pressable accessibilityLabel="Synchronize pending scans" onPress={() => void queue.syncNow()} style={{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="refresh-outline" size={18} color={colors.primary} /></Pressable></View>
        <ConnectivityPill online={queue.online} syncing={queue.syncing} count={queue.count} />
        {response && <Card style={{ padding: 14 }}><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>{[['Completed', response.summary.done, colors.success], ['Due', response.summary.due, colors.warning], ['Overdue', response.summary.overdue, colors.danger]].map(([label, value, color]) => <View key={String(label)} style={{ gap: 3 }}><Text style={{ color: colors.muted, fontSize: 12 }}>{label}</Text><Text style={{ color: String(color), fontSize: 20, fontWeight: '800' }}>{value}</Text></View>)}</View></Card>}
        <View style={{ backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}><Ionicons name="search-outline" size={18} color={colors.muted} /><TextInput accessibilityLabel="Search rooms" placeholder="Search room name" placeholderTextColor={colors.muted} value={search} onChangeText={setSearch} style={{ color: colors.text, height: 46, marginLeft: 8, flex: 1 }} /></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><Ionicons name="options-outline" size={16} color={colors.muted} /><FlatList horizontal showsHorizontalScrollIndicator={false} data={filters} keyExtractor={(item) => item.id} contentContainerStyle={{ gap: 7 }} renderItem={({ item }) => <Pressable onPress={() => setStatus(item.id)} style={{ backgroundColor: status === item.id ? colors.primary : colors.surface, borderColor: status === item.id ? colors.primary : colors.border, borderWidth: 1, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 }}><Text style={{ color: status === item.id ? '#fff' : colors.text, fontSize: 12, fontWeight: '700' }}>{item.label}</Text></Pressable>} /></View>
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={floors} keyExtractor={(item) => item} contentContainerStyle={{ gap: 8 }} renderItem={({ item }) => <Pressable onPress={() => setFloor(item)} style={{ backgroundColor: floor === item ? colors.primarySoft : colors.surface, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 }}><Text style={{ color: floor === item ? colors.primary : colors.muted, fontSize: 12, fontWeight: '600' }}>{item}</Text></Pressable>} />
      </View>}
      ListEmptyComponent={loading ? <LoadingState label="Loading assigned rooms…" /> : error ? <Card><Text style={{ color: colors.danger, lineHeight: 20 }}>{error}</Text><Pressable onPress={() => void fetchRooms()}><Text style={{ color: colors.primary, fontWeight: '700' }}>Retry</Text></Pressable></Card> : <EmptyState title={response?.rooms.length ? 'No matching rooms' : 'No rooms assigned today'} message={response?.rooms.length ? 'Try a different search or filter.' : 'Your administrator will assign rooms and schedules here. Pull down to refresh.'} />}
      renderItem={({ item }: { item: AssignedRoom }) => <RoomCard room={item} />} />
  </View>;
}
function RoomCard({ room }: { room: AssignedRoom }) { const { colors } = useTheme(); return <Card><View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 17, fontWeight: '800' }}>{room.name}</Text><Text style={{ color: colors.muted, fontSize: 13 }}>Floor {room.floor}</Text></View><StatusBadge status={room.status} /></View><View style={{ height: 1, backgroundColor: colors.border }} /><View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: colors.muted, fontSize: 12 }}>Cleaning window</Text><Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{room.window_start}–{room.window_end}</Text></View>{room.status !== 'done' && <Text style={{ color: colors.muted, fontSize: 12 }}>Scan the room QR to confirm cleaning. Manual completion is not available.</Text>}</Card>; }
