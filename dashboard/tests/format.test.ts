import { describe, expect, it } from 'vitest';
import { addDateDays, classNames, dateIsoInTimezone, todayIso } from '../src/utils/format';
describe('dashboard utility behavior', () => {
  it('joins only active Tailwind conditions', () => expect(classNames('base', false, null, 'active')).toBe('base active'));
  it('emits a date-only value suitable for API date filters', () => expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/));
  it('calculates business-local dates and adjacent dates without relying on browser timezone', () => {
    expect(dateIsoInTimezone(new Date('2026-12-15T23:30:00Z'), 'Africa/Cairo')).toBe('2026-12-16');
    expect(addDateDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});
