import type { CleaningStatus, Occurrence, ScheduleLike } from '../types/domain.js';

export interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; second: number; }
const partsFormatter = new Map<string, Intl.DateTimeFormat>();
function formatter(timeZone: string): Intl.DateTimeFormat {
  let value = partsFormatter.get(timeZone);
  if (!value) {
    value = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    partsFormatter.set(timeZone, value);
  }
  return value;
}
export function localParts(date: Date, timeZone: string): LocalParts {
  const fields = Object.fromEntries(formatter(timeZone).formatToParts(date).map((part) => [part.type, part.value]));
  return { year: Number(fields.year), month: Number(fields.month), day: Number(fields.day), hour: Number(fields.hour), minute: Number(fields.minute), second: Number(fields.second) };
}
export function localDateString(date: Date, timeZone: string): string {
  const p = localParts(date, timeZone);
  return `${p.year.toString().padStart(4, '0')}-${p.month.toString().padStart(2, '0')}-${p.day.toString().padStart(2, '0')}`;
}
export function addLocalDays(dateString: string, amount: number): string {
  const [year, month, day] = dateString.split('-').map(Number);
  const value = new Date(Date.UTC(year!, month! - 1, day! + amount));
  return `${value.getUTCFullYear().toString().padStart(4, '0')}-${(value.getUTCMonth() + 1).toString().padStart(2, '0')}-${value.getUTCDate().toString().padStart(2, '0')}`;
}
export function isoWeekday(dateString: string): number {
  const [year, month, day] = dateString.split('-').map(Number);
  const dayIndex = new Date(Date.UTC(year!, month! - 1, day!)).getUTCDay();
  return dayIndex === 0 ? 7 : dayIndex;
}
function clock(value: string): { hour: number; minute: number } {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match) throw new Error(`Invalid schedule time ${value}`);
  return { hour: Number(match[1]), minute: Number(match[2]) };
}
export function localDateTimeToUtc(dateString: string, timeString: string, timeZone: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  const { hour, minute } = clock(timeString);
  const targetAsUtc = Date.UTC(year!, month! - 1, day!, hour, minute);
  let guess = targetAsUtc;
  // Iterative offset correction handles IANA UTC offsets and DST changes without a fixed Cairo offset.
  for (let count = 0; count < 5; count += 1) {
    const shown = localParts(new Date(guess), timeZone);
    const shownAsUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, shown.second);
    const correction = targetAsUtc - shownAsUtc;
    guess += correction;
    if (correction === 0) break;
  }
  return new Date(guess);
}
export function buildOccurrence(schedule: ScheduleLike, occurrenceDate: string, timeZone: string): Omit<Occurrence, 'status'> | null {
  if (schedule.is_active === false) return null;
  if (schedule.effective_from && occurrenceDate < schedule.effective_from) return null;
  if (schedule.effective_until && occurrenceDate > schedule.effective_until) return null;
  if (schedule.frequency === 'weekly' && !schedule.days_of_week.includes(isoWeekday(occurrenceDate))) return null;
  const endDate = schedule.window_end <= schedule.window_start ? addLocalDays(occurrenceDate, 1) : occurrenceDate;
  const start = localDateTimeToUtc(occurrenceDate, schedule.window_start, timeZone);
  const end = localDateTimeToUtc(endDate, schedule.window_end, timeZone);
  return { schedule_id: schedule.id, room_id: schedule.room_id, ...(schedule.assigned_to ? { assigned_to: schedule.assigned_to } : {}), occurrence_date: occurrenceDate, window_start: schedule.window_start, window_end: schedule.window_end, starts_at: start.toISOString(), ends_at: end.toISOString() };
}
export function classifyOccurrence(occurrence: Omit<Occurrence, 'status'>, now: Date, completed: boolean, timeZone: string): CleaningStatus {
  if (completed) return 'done';
  const today = localDateString(now, timeZone);
  const deadline = new Date(occurrence.ends_at).getTime();
  if (now.getTime() <= deadline) return 'due';
  return occurrence.occurrence_date < today ? 'missed' : 'overdue';
}
export function generateOccurrences(schedules: ScheduleLike[], fromDate: string, toDate: string, timeZone: string, now: Date, completedKeys: Set<string> = new Set()): Occurrence[] {
  const results: Occurrence[] = [];
  for (const schedule of schedules) {
    for (let current = fromDate; current <= toDate; current = addLocalDays(current, 1)) {
      const occurrence = buildOccurrence(schedule, current, timeZone);
      if (!occurrence) continue;
      const key = `${occurrence.schedule_id}:${occurrence.occurrence_date}`;
      results.push({ ...occurrence, status: classifyOccurrence(occurrence, now, completedKeys.has(key), timeZone) });
    }
  }
  return results;
}
export function occurrenceKey(scheduleId: string, date: string): string { return `${scheduleId}:${date}`; }
