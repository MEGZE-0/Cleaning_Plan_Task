import { describe, expect, it } from 'vitest';
import { buildOccurrence, classifyOccurrence, generateOccurrences, isoWeekday } from './scheduling.js';
import type { ScheduleLike } from '../types/domain.js';
const overnight: ScheduleLike = { id: 'schedule-1', room_id: 'room-1', assigned_to: 'staff-1', frequency: 'daily', days_of_week: [1,2,3,4,5,6,7], window_start: '23:00', window_end: '02:00', effective_from: '2026-12-01', is_active: true };
describe('schedule occurrence engine', () => {
  it('uses ISO weekday recurrence and preserves a weekly schedule only on selected days', () => {
    expect(isoWeekday('2026-12-14')).toBe(1);
    const weekly: ScheduleLike = { ...overnight, frequency: 'weekly', days_of_week: [1,3] };
    expect(buildOccurrence(weekly, '2026-12-14', 'Africa/Cairo')).not.toBeNull();
    expect(buildOccurrence(weekly, '2026-12-15', 'Africa/Cairo')).toBeNull();
  });
  it('calculates an overnight end on the next local date', () => {
    const occurrence = buildOccurrence(overnight, '2026-12-16', 'Africa/Cairo');
    expect(occurrence).not.toBeNull();
    expect(new Date(occurrence!.ends_at).getTime()).toBeGreaterThan(new Date(occurrence!.starts_at).getTime());
    expect(occurrence!.occurrence_date).toBe('2026-12-16');
  });
  it('keeps an incomplete occurrence Due until its window closes', () => {
    const occurrence = buildOccurrence({ ...overnight, window_start: '08:00', window_end: '10:00' }, '2026-12-16', 'Africa/Cairo')!;
    const beforeDeadline = new Date(new Date(occurrence.ends_at).getTime() - 1000);
    expect(classifyOccurrence(occurrence, beforeDeadline, false, 'Africa/Cairo')).toBe('due');
    expect(classifyOccurrence(occurrence, new Date(new Date(occurrence.ends_at).getTime() + 1000), false, 'Africa/Cairo')).toBe('overdue');
  });
  it('does not mark a server-confirmed cleaning overdue if sync occurs after the deadline', () => {
    const occurrence = buildOccurrence(overnight, '2026-12-16', 'Africa/Cairo')!;
    expect(classifyOccurrence(occurrence, new Date('2026-12-18T00:00:00Z'), true, 'Africa/Cairo')).toBe('done');
  });
  it('includes an upcoming window within today because deadline-based Due is not Not Yet Due', () => {
    const schedule: ScheduleLike = { ...overnight, window_start: '23:00', window_end: '23:30' };
    const items = generateOccurrences([schedule], '2026-12-16', '2026-12-16', 'Africa/Cairo', new Date('2026-12-16T00:00:00Z'));
    expect(items).toHaveLength(1);
    expect(items[0]?.status).toBe('due');
  });
});
