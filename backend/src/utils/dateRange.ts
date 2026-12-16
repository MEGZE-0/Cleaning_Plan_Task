import { addLocalDays, localDateTimeToUtc } from '../services/scheduling.js';
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
export interface ScanRange { from?: string; to?: string; toExclusive: boolean; }
function normalize(value: string, edge: 'from' | 'to', timezone: string): { instant: string; exclusive: boolean } {
  if (DATE_ONLY.test(value)) {
    const date = edge === 'to' ? addLocalDays(value, 1) : value;
    return { instant: localDateTimeToUtc(date, '00:00', timezone).toISOString(), exclusive: edge === 'to' };
  }
  return { instant: new Date(value).toISOString(), exclusive: false };
}
/** Date-only scan filters are inclusive business-local calendar dates; ISO timestamps are exact instants. */
export function normalizeScanRange(from: string | undefined, to: string | undefined, timezone: string): ScanRange {
  const start = from ? normalize(from, 'from', timezone) : undefined;
  const end = to ? normalize(to, 'to', timezone) : undefined;
  if (start && end) {
    const startMs = Date.parse(start.instant); const endMs = Date.parse(end.instant);
    if (end.exclusive ? startMs >= endMs : startMs > endMs) throw new RangeError('The start date must not be after the end date.');
  }
  return { ...(start ? { from: start.instant } : {}), ...(end ? { to: end.instant } : {}), toExclusive: end?.exclusive ?? false };
}
