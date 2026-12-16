import { describe, expect, it } from 'vitest';
import type { ScheduleLike } from '../types/domain.js';
import { findOverdueNotificationCandidates, overdueRetryDelaySeconds } from './overdueNotifications.js';

const now = new Date('2026-12-16T10:01:00.000Z'); // 12:01 in Africa/Cairo
const roomRows = [
  { id: 'room-active', name: 'Reception East', is_active: true },
  { id: 'room-inactive', name: 'Storage', is_active: false },
];
function schedule(id: string, roomId: string, assignedTo: string, start = '10:00', end = '11:00'): ScheduleLike {
  return { id, room_id: roomId, assigned_to: assignedTo, frequency: 'daily', days_of_week: [1, 2, 3, 4, 5, 6, 7], window_start: start, window_end: end, is_active: true, effective_from: '2026-12-01', effective_until: null };
}

describe('overdue notification selection', () => {
  it('selects only completed-window gaps for active rooms and includes the intended staff/date', () => {
    const candidates = findOverdueNotificationCandidates(
      [
        schedule('schedule-due', 'room-active', 'staff-1'),
        schedule('schedule-done', 'room-active', 'staff-2'),
        schedule('schedule-inactive-room', 'room-inactive', 'staff-3'),
      ],
      [{ schedule_id: 'schedule-done', occurrence_date: '2026-12-16' }],
      roomRows,
      '2026-12-16',
      '2026-12-16',
      'Africa/Cairo',
      now,
    );
    expect(candidates).toEqual([{
      schedule_id: 'schedule-due',
      room_id: 'room-active',
      user_id: 'staff-1',
      occurrence_date: '2026-12-16',
      room_name: 'Reception East',
      window_end: '11:00',
    }]);
  });

  it('does not notify before a window ends and includes missed overnight work from the prior date', () => {
    const beforeDeadline = findOverdueNotificationCandidates(
      [schedule('schedule-future', 'room-active', 'staff-1', '12:00', '13:00')],
      [], roomRows, '2026-12-16', '2026-12-16', 'Africa/Cairo', now,
    );
    const afterOvernightDeadline = findOverdueNotificationCandidates(
      [schedule('schedule-overnight', 'room-active', 'staff-1', '23:00', '02:00')],
      [], roomRows, '2026-12-15', '2026-12-16', 'Africa/Cairo', new Date('2026-12-16T01:01:00.000Z'),
    );
    expect(beforeDeadline).toEqual([]);
    expect(afterOvernightDeadline).toEqual([expect.objectContaining({ schedule_id: 'schedule-overnight', occurrence_date: '2026-12-15' })]);
  });

  it('applies bounded exponential retries', () => {
    expect(overdueRetryDelaySeconds(0)).toBe(30);
    expect(overdueRetryDelaySeconds(1)).toBe(30);
    expect(overdueRetryDelaySeconds(4)).toBe(240);
    expect(overdueRetryDelaySeconds(99)).toBe(3600);
  });
});
