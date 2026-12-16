export interface SchedulePattern { frequency: 'daily' | 'weekly'; days_of_week: number[]; window_start: string; window_end: string; }
const MINUTES_PER_DAY = 24 * 60;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
function minutes(value: string): number { const [hour, minute] = value.slice(0, 5).split(':').map(Number); return hour! * 60 + minute!; }
function intervals(schedule: SchedulePattern): Array<[number, number]> {
  const days = schedule.frequency === 'daily' ? [1, 2, 3, 4, 5, 6, 7] : [...new Set(schedule.days_of_week)];
  const start = minutes(schedule.window_start); const end = minutes(schedule.window_end);
  return days.map((day) => {
    const begins = (day - 1) * MINUTES_PER_DAY + start;
    const ends = (day - 1) * MINUTES_PER_DAY + end + (end <= start ? MINUTES_PER_DAY : 0);
    return [begins, ends];
  });
}
/** Detects overlapping recurrence windows, including overnight spill into the following ISO weekday. */
export function schedulesOverlap(a: SchedulePattern, b: SchedulePattern): boolean {
  const aIntervals = intervals(a); const bIntervals = intervals(b);
  return aIntervals.some(([aStart, aEnd]) => bIntervals.some(([baseStart, baseEnd]) =>
    [-MINUTES_PER_WEEK, 0, MINUTES_PER_WEEK].some((shift) => {
      const bStart = baseStart + shift; const bEnd = baseEnd + shift;
      return aStart < bEnd && bStart < aEnd;
    }),
  ));
}
