import { getDatabase } from '../storage/database';
import type { AssignedRoom, RoomListResponse } from '../types';
import { apiGet } from './api';

export async function loadRooms(ownerId: string): Promise<RoomListResponse> {
  try {
    const response = await apiGet<RoomListResponse>('/rooms/my');
    const db = await getDatabase();
    await db.runAsync('DELETE FROM cached_rooms WHERE owner_id = ?', ownerId);
    for (const room of response.rooms) {
      await db.runAsync(`INSERT OR REPLACE INTO cached_rooms (owner_id,room_id,name,floor,qr_token,schedule_id,occurrence_date,window_start,window_end,starts_at,ends_at,status,cached_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, ownerId, room.id, room.name, room.floor, room.qr_token, room.schedule_id, room.occurrence_date, room.window_start, room.window_end, room.starts_at, room.ends_at, room.status, Date.now());
    }
    return response;
  } catch (error) {
    const db = await getDatabase();
    const rows = await db.getAllAsync<AssignedRoom>('SELECT room_id as id,name,floor,qr_token,1 as is_active,schedule_id,occurrence_date,window_start,window_end,starts_at,ends_at,status,NULL as synced_at FROM cached_rooms WHERE owner_id = ? ORDER BY floor,name', ownerId);
    if (!rows.length) throw error;
    return { date: rows[0]!.occurrence_date, rooms: rows, summary: { total: rows.length, done: rows.filter((room) => room.status === 'done').length, due: rows.filter((room) => room.status === 'due').length, overdue: rows.filter((room) => room.status === 'overdue').length } };
  }
}
export async function cachedRoomForToken(ownerId: string, token: string): Promise<AssignedRoom | null> {
  const db = await getDatabase();
  return await db.getFirstAsync<AssignedRoom>('SELECT room_id as id,name,floor,qr_token,1 as is_active,schedule_id,occurrence_date,window_start,window_end,starts_at,ends_at,status,NULL as synced_at FROM cached_rooms WHERE owner_id = ? AND qr_token = ? LIMIT 1', ownerId, token) ?? null;
}
