import { describe, expect, it } from 'vitest';
import { schedulesOverlap } from './scheduleConflict.js';
const pattern = (frequency: 'daily' | 'weekly', days_of_week: number[], window_start: string, window_end: string) => ({ frequency, days_of_week, window_start, window_end });
describe('recurring schedule overlap detection', () => {
  it('detects a daily overlap with any weekly occurrence', () => {
    expect(schedulesOverlap(pattern('daily', [], '08:00', '10:00'), pattern('weekly', [2], '09:00', '11:00'))).toBe(true);
  });
  it('detects a weekly overnight window overlapping the next weekday', () => {
    expect(schedulesOverlap(pattern('weekly', [1], '22:00', '02:00'), pattern('weekly', [2], '01:00', '03:00'))).toBe(true);
    expect(schedulesOverlap(pattern('weekly', [1], '22:00', '02:00'), pattern('weekly', [2], '03:00', '04:00'))).toBe(false);
  });
  it('handles overnight windows crossing Sunday into Monday', () => {
    expect(schedulesOverlap(pattern('weekly', [7], '22:00', '02:00'), pattern('weekly', [1], '01:00', '03:00'))).toBe(true);
  });
  it('does not report non-overlapping weekday patterns', () => {
    expect(schedulesOverlap(pattern('weekly', [1], '08:00', '09:00'), pattern('weekly', [2], '08:00', '09:00'))).toBe(false);
  });
});
