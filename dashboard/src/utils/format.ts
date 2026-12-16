export function formatDate(value: string | Date, options?: Intl.DateTimeFormatOptions): string { return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', ...(options ?? {}) }).format(new Date(value)); }
export function formatDateTime(value: string | Date): string { return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)); }
export function classNames(...values: Array<string | false | null | undefined>): string { return values.filter(Boolean).join(' '); }
export function dateIsoInTimezone(date: Date, timeZone = 'Africa/Cairo'): string {
  const fields = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${fields.year}-${fields.month}-${fields.day}`;
}
export function addDateDays(value: string, amount: number): string {
  const [year, month, day] = value.split('-').map(Number); const next = new Date(Date.UTC(year!, month! - 1, day! + amount));
  return `${next.getUTCFullYear()}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
}
export function todayIso(timeZone = 'Africa/Cairo'): string { return dateIsoInTimezone(new Date(), timeZone); }
export function dateOffsetIso(days: number, timeZone = 'Africa/Cairo'): string { return addDateDays(todayIso(timeZone), days); }
