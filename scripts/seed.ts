import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { addLocalDays, localDateString, localDateTimeToUtc } from '../backend/src/services/scheduling.js';
import { createQrToken } from '../backend/src/services/qr.js';
loadDotenv({ path: resolve(process.cwd(), 'backend/.env') });
loadDotenv({ path: resolve(process.cwd(), '.env') });

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const timezone = process.env.BUSINESS_TIMEZONE ?? 'Africa/Cairo';
const required = ['SEED_ADMIN_EMAIL', 'SEED_ADMIN_PASSWORD', 'SEED_STAFF_EMAIL', 'SEED_STAFF_PASSWORD'] as const;
for (const key of required) if (!process.env[key]) throw new Error(`Set ${key} in backend/.env before running the development seed.`);
if (!url || !serviceKey) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env before running the seed.');
if ((process.env.SEED_ADMIN_EMAIL ?? '').toLowerCase() === (process.env.SEED_STAFF_EMAIL ?? '').toLowerCase()) throw new Error('The seed administrator and staff must use different email addresses.');
if ((process.env.SEED_ADMIN_PASSWORD ?? '').length < 12 || (process.env.SEED_STAFF_PASSWORD ?? '').length < 12) throw new Error('Seed passwords must contain at least 12 characters.');
const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
interface SeedUser { id: string; email: string; name: string; role: 'admin' | 'staff'; }
async function findUser(email: string) {
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 500 });
    if (error) throw new Error(`Could not list Auth users: ${error.message}`);
    const found = data.users.find((user) => user.email?.toLowerCase() === email.toLowerCase());
    if (found) return found;
    if (data.users.length < 500) return null;
  }
  throw new Error('The Auth directory has more than 10,000 users; find the seed user manually first.');
}
async function ensureUser(email: string, password: string, name: string, role: 'admin' | 'staff'): Promise<SeedUser> {
  let authUser = await findUser(email);
  if (!authUser) {
    const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name } });
    if (error || !data.user) throw new Error(`Could not create development ${role} Auth user: ${error?.message ?? 'empty Auth response'}`);
    authUser = data.user;
  } else {
    // Make documented non-production test credentials deterministic on repeat runs.
    const { data, error } = await db.auth.admin.updateUserById(authUser.id, { email, password, email_confirm: true, user_metadata: { name } });
    if (error || !data.user) throw new Error(`Could not refresh development ${role} Auth credentials: ${error?.message ?? 'empty Auth response'}`);
    authUser = data.user;
  }
  const { error: profileError } = await db.from('profiles').upsert({ id: authUser.id, name, email, role }, { onConflict: 'id' });
  if (profileError) throw new Error(`Auth account exists but trusted profile seed failed: ${profileError.message}`);
  return { id: authUser.id, email, name, role };
}
function deterministicUuid(value: string): string {
  const hex = createHash('sha256').update(value).digest('hex').slice(0, 32).split('');
  hex[12] = '5'; hex[16] = ((Number.parseInt(hex[16]!, 16) & 3) | 8).toString(16);
  const joined = hex.join('');
  return `${joined.slice(0,8)}-${joined.slice(8,12)}-${joined.slice(12,16)}-${joined.slice(16,20)}-${joined.slice(20)}`;
}
interface SeedRoom { id: string; name: string; floor: string; qr_token: string; }
async function ensureRoom(name: string, floor: string): Promise<SeedRoom> {
  const { data: found, error: selectError } = await db.from('rooms').select('id,name,floor,qr_token').eq('name', name).eq('floor', floor).maybeSingle();
  if (selectError) throw new Error(`Could not find room ${name}: ${selectError.message}`);
  if (found) return found as SeedRoom;
  const { data, error } = await db.from('rooms').insert({ name, floor, qr_token: createQrToken(), is_active: true }).select('id,name,floor,qr_token').single();
  if (error || !data) throw new Error(`Could not create room ${name}: ${error?.message ?? 'empty response'}`);
  return data as SeedRoom;
}
async function main() {
  const admin = await ensureUser(process.env.SEED_ADMIN_EMAIL!, process.env.SEED_ADMIN_PASSWORD!, 'Demo Administrator', 'admin');
  const staff = await ensureUser(process.env.SEED_STAFF_EMAIL!, process.env.SEED_STAFF_PASSWORD!, 'Demo Cleaner', 'staff');
  const baseNames = ['Reception East', 'Meeting Suite A', 'Meeting Suite B', 'Open Office North', 'Open Office South', 'Break Room', 'Washroom North', 'Washroom South', 'Training Room 1', 'Training Room 2'];
  const rooms: SeedRoom[] = [];
  for (let i = 0; i < baseNames.length; i += 1) rooms.push(await ensureRoom(baseNames[i]!, i < 4 ? '1' : i < 7 ? '2' : '3'));
  rooms.sort((a, b) => a.floor.localeCompare(b.floor) || a.name.localeCompare(b.name));
  const today = localDateString(new Date(), timezone);
  const historyStart = addLocalDays(today, -7);
  const schedules = new Map<string, { id: string; start: string; end: string }>();
  for (let index = 0; index < rooms.length; index += 1) {
    const room = rooms[index]!;
    const hour = 8 + (index % 4);
    const start = `${String(hour).padStart(2, '0')}:00:00`;
    const end = `${String(hour + 2).padStart(2, '0')}:00:00`;
    const { data: existing, error: existingError } = await db.from('cleaning_schedules').select('id,window_start,window_end').eq('room_id', room.id).eq('assigned_to', staff.id).eq('frequency', 'daily').eq('window_start', start).maybeSingle();
    if (existingError) throw new Error(`Could not read schedule for ${room.name}: ${existingError.message}`);
    if (existing) { schedules.set(room.id, { id: existing.id, start: existing.window_start, end: existing.window_end }); continue; }
    const scheduleId = deterministicUuid(`cleaning-plan-seed-schedule:${room.id}:${staff.id}`);
    const { data, error } = await db.from('cleaning_schedules').insert({ id: scheduleId, room_id: room.id, assigned_to: staff.id, frequency: 'daily', days_of_week: [1,2,3,4,5,6,7], window_start: start, window_end: end, effective_from: historyStart, is_active: true }).select('id,window_start,window_end').single();
    if (error || !data) throw new Error(`Could not create schedule for ${room.name}: ${error?.message ?? 'empty response'}`);
    schedules.set(room.id, { id: data.id, start: data.window_start, end: data.window_end });
  }
  let inserted = 0, skippedMissed = 0;
  for (let offset = 7; offset >= 1; offset -= 1) {
    const day = addLocalDays(today, -offset);
    for (const [index, room] of rooms.entries()) {
      // Intentional gap: these expected occurrences remain missed for reporting demonstration.
      if (room.name === 'Training Room 2' && (offset === 1 || offset === 2)) { skippedMissed += 1; continue; }
      const schedule = schedules.get(room.id)!;
      const id = deterministicUuid(`cleaning-plan-seed-scan:${schedule.id}:${day}`);
      const [hour, minute] = schedule.start.slice(0, 5).split(':').map(Number);
      const scanAt = localDateTimeToUtc(day, `${String(hour).padStart(2,'0')}:${String((minute ?? 0) + 5).padStart(2,'0')}`, timezone).toISOString();
      const checklist = { floor_cleaned: true, surfaces_cleaned: index % 2 === 0, waste_removed: true, supplies_replenished: index % 3 === 0, final_inspection: true };
      const { error } = await db.rpc('record_cleaning_scan', { p_scan_id: id, p_qr_token: room.qr_token, p_scanned_at: scanAt, p_checklist: checklist, p_user_id: staff.id, p_timezone: timezone });
      if (error) {
        if (error.message.includes('OCCURRENCE_ALREADY_COMPLETED')) continue;
        throw new Error(`Could not seed scan for ${room.name} on ${day}: ${error.message}`);
      }
      inserted += 1;
    }
  }
  console.info(`Development fixtures ready: 10 rooms, 10 schedules, ${inserted} confirmed scans, ${skippedMissed} intentionally missed occurrences.`);
  console.info(`Auth accounts: ${admin.email} (admin) and ${staff.email} (staff). Passwords are not printed; use the values configured in backend/.env.`);
  console.info('Seed IDs and room lookups are repeatable. QR values are random on first creation and remain stable on subsequent runs.');
}
void main().catch((error: unknown) => { console.error(error instanceof Error ? error.message : error); process.exitCode = 1; });
