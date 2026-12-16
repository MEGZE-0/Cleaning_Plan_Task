import { describe, expect, it } from 'vitest';
import type { AssignedRoom } from '../types';
import { parseQrToken } from '../utils/qr';
import { filterAssignedRooms } from '../utils/roomFilters';
import { queueBelongsTo, retryDelayMs } from '../utils/syncPolicy';
const rooms: AssignedRoom[] = [
  { id: 'a', name: 'North Hall', floor: '1', qr_token: 'a'.repeat(32), is_active: true, schedule_id: 's1', occurrence_date: '2026-12-16', window_start: '08:00', window_end: '10:00', starts_at: '', ends_at: '', status: 'due', synced_at: null },
  { id: 'b', name: 'South Hall', floor: '2', qr_token: 'b'.repeat(32), is_active: true, schedule_id: 's2', occurrence_date: '2026-12-16', window_start: '08:00', window_end: '10:00', starts_at: '', ends_at: '', status: 'done', synced_at: null },
];
describe('mobile scan and offline policies', () => {
  it('accepts generated CPM tokens and rejects arbitrary text', () => { expect(parseQrToken(` CPM:${'a'.repeat(32)} `)).toBe('a'.repeat(32)); expect(parseQrToken('hello world')).toBeNull(); });
  it('combines room search, floor and status filters', () => { expect(filterAssignedRooms(rooms, { search: 'north', floor: '1', status: 'due' })).toHaveLength(1); expect(filterAssignedRooms(rooms, { search: '', floor: '1', status: 'done' })).toHaveLength(0); });
  it('isolates offline work to its authenticated owner', () => { expect(queueBelongsTo('staff-a', 'staff-a')).toBe(true); expect(queueBelongsTo('staff-a', 'staff-b')).toBe(false); });
  it('uses bounded exponential backoff', () => { expect(retryDelayMs(0)).toBe(1500); expect(retryDelayMs(1)).toBe(3000); expect(retryDelayMs(10)).toBe(300000); });
});
