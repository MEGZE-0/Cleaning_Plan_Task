import { randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const database = new PGlite({ extensions: { pgcrypto } });
const migrationUrl = new URL('../../supabase/migrations/202612160001_initial_schema.sql', import.meta.url);
const roleMigrationUrl = new URL('../../supabase/migrations/202612160002_access_token_role.sql', import.meta.url);
const seedUrl = new URL('../../supabase/seed.sql', import.meta.url);
const seedRoomNames = [
  'Reception East', 'Meeting Suite A', 'Meeting Suite B', 'Open Office North', 'Open Office South',
  'Break Room', 'Washroom North', 'Washroom South', 'Training Room 1', 'Training Room 2',
];

interface AuthUserFixture { id: string; email: string; }
interface RoomFixture { id: string; qrToken: string; }
interface ScanResponse { status: string; scan: { id: string; room_id: string; photo_url: string | null }; }
interface DeliveryFixture { id: string; schedule_id: string; room_id: string; user_id: string; occurrence_date: string; status: string; attempt_count: number; }

async function createUser(label: string, role: 'staff' | 'admin' = 'staff', metadataRole: string = role): Promise<AuthUserFixture> {
  const user = { id: randomUUID(), email: `${label}-${randomUUID()}@test.invalid` };
  await database.query(
    'insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3::jsonb)',
    [user.id, user.email, JSON.stringify({ name: label, role: metadataRole })],
  );
  if (role === 'admin') await database.query("update public.profiles set role = 'admin' where id = $1", [user.id]);
  return user;
}

async function createRoom(label: string): Promise<RoomFixture> {
  const room = { id: randomUUID(), qrToken: randomBytes(32).toString('hex') };
  await database.query('insert into public.rooms (id, name, floor, qr_token) values ($1, $2, $3, $4)', [room.id, `${label} ${room.id.slice(0, 8)}`, 'test', room.qrToken]);
  return room;
}

async function createSchedule(roomId: string, userId: string): Promise<string> {
  const scheduleId = randomUUID();
  await database.query(
    `insert into public.cleaning_schedules
      (id, room_id, assigned_to, frequency, days_of_week, window_start, window_end, effective_from)
     values ($1, $2, $3, 'daily', array[1,2,3,4,5,6,7]::smallint[], '00:00:00', '23:59:59.999999', current_date - 2)`,
    [scheduleId, roomId, userId],
  );
  return scheduleId;
}

async function currentDatabaseTime(): Promise<Date | string> {
  const result = await database.query<{ scanned_at: Date | string }>('select clock_timestamp() as scanned_at');
  return result.rows[0]!.scanned_at;
}

async function recordScan(scanId: string, room: RoomFixture, scheduleId: string, userId: string, scannedAt: Date | string, checklist = { cleaned: true }): Promise<ScanResponse> {
  const result = await database.query<{ result: ScanResponse }>(
    'select public.record_cleaning_scan($1, $2, $3, $4::jsonb, $5, $6) as result',
    [scanId, room.qrToken, scannedAt, JSON.stringify(checklist), userId, 'UTC'],
  );
  return result.rows[0]!.result;
}

async function callClaim(candidates: unknown[], leaseSeconds = 300): Promise<DeliveryFixture[]> {
  const result = await database.query<Omit<DeliveryFixture, 'occurrence_date'> & { occurrence_date: Date | string }>(
    'select * from public.claim_overdue_notification_deliveries($1::jsonb, $2)',
    [JSON.stringify(candidates), leaseSeconds],
  );
  return result.rows.map((row) => ({
    ...row,
    occurrence_date: row.occurrence_date instanceof Date ? row.occurrence_date.toISOString().slice(0, 10) : row.occurrence_date,
  }));
}

async function asAuthenticated<T>(userId: string, callback: () => Promise<T>): Promise<T> {
  await database.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await database.exec('set role authenticated');
  try {
    return await callback();
  } finally {
    await database.exec('reset role');
    await database.query("select set_config('request.jwt.claim.sub', '', false)");
  }
}

describe('PostgreSQL migration and core RPC integration (PGlite)', () => {
  beforeAll(async () => {
    // This bootstrap mirrors only the Supabase objects the migration expects; it is not a substitute for Supabase Auth/Storage.
    await database.exec(`
      set time zone 'UTC';
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create role supabase_auth_admin;
      create schema auth;
      create schema storage;
      create table auth.users (
        id uuid primary key,
        email text,
        raw_user_meta_data jsonb not null default '{}'::jsonb
      );
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      create table storage.buckets (
        id text primary key,
        name text not null,
        public boolean not null,
        file_size_limit bigint,
        allowed_mime_types text[]
      );
    `);
    await database.exec(await readFile(migrationUrl, 'utf8'));
    await database.exec(await readFile(roleMigrationUrl, 'utf8'));
    // Supabase grants schema/function usage for authenticated JWT clients by default.
    await database.exec('grant usage on schema public, auth to authenticated, anon; grant execute on function auth.uid() to authenticated, anon;');
  }, 120_000);

  afterAll(async () => { await database.close(); });

  it('runs the migration and applies the development SQL seed idempotently', async () => {
    const user = await createUser('Seed staff', 'staff', 'admin');
    const profile = await database.query<{ role: string }>('select role from public.profiles where id = $1', [user.id]);
    expect(profile.rows[0]?.role).toBe('staff');

    const seedSql = await readFile(seedUrl, 'utf8');
    await database.exec(seedSql);
    await database.exec(seedSql);
    const counts = await database.query<{ rooms: number; schedules: number; revisions: number }>(
      `select
        (select count(*)::int from public.rooms where name = any($1::text[])) as rooms,
        (select count(*)::int from public.cleaning_schedules s join public.rooms r on r.id = s.room_id where r.name = any($1::text[])) as schedules,
        (select count(*)::int from public.cleaning_schedule_revisions revision join public.rooms r on r.id = revision.room_id where r.name = any($1::text[])) as revisions`,
      [seedRoomNames],
    );
    expect(counts.rows[0]).toEqual({ rooms: 10, schedules: 10, revisions: 10 });
  });

  it('issues the trusted profile role without changing the Postgres role claim', async () => {
    const staff = await createUser('hook-staff', 'staff', 'admin');
    const admin = await createUser('hook-admin', 'admin');
    const hook = 'select public.add_application_role_to_token($1::jsonb) -> \'claims\' as claims';
    const event = (id: string) => JSON.stringify({
      user_id: id,
      claims: { role: 'authenticated', user_role: 'admin', sub: id },
    });
    await asAuthenticated(staff.id, async () => {
      await expect(database.query(hook, [event(staff.id)])).rejects.toThrow(/permission denied/);
    });
    await database.exec('set role supabase_auth_admin');
    try {
      for (const [user, role] of [[staff, 'staff'], [admin, 'admin']] as const) {
        const result = await database.query(hook, [event(user.id)]);
        expect(result.rows).toEqual([{ claims: { role: 'authenticated', user_role: role, sub: user.id } }]);
      }
      const missing = randomUUID();
      const result = await database.query(hook, [event(missing)]);
      expect(result.rows).toEqual([{ claims: { role: 'authenticated', sub: missing } }]);
    } finally {
      await database.exec('reset role');
    }
  });

  it('records idempotent scans, appends photo events, and verifies the audit hash chain', async () => {
    const user = await createUser('Scan staff');
    const room = await createRoom('Scan RPC room');
    const scheduleId = await createSchedule(room.id, user.id);
    const scanId = randomUUID();
    const scannedAt = await currentDatabaseTime();
    const before = await database.query<{ result: { verified_count: number } }>('select public.verify_audit_chain() as result');

    const created = await recordScan(scanId, room, scheduleId, user.id, scannedAt);
    expect(created.status).toBe('created');
    expect((await recordScan(scanId, room, scheduleId, user.id, scannedAt)).status).toBe('existing');
    await expect(recordScan(scanId, room, scheduleId, user.id, scannedAt, { cleaned: false })).rejects.toThrow('SCAN_ID_CONFLICT');
    await expect(recordScan(randomUUID(), room, scheduleId, user.id, scannedAt)).rejects.toThrow('OCCURRENCE_ALREADY_COMPLETED');

    const photoKey = `${user.id}/${scanId}/${'a'.repeat(64)}.jpg`;
    const attached = await database.query<{ result: { status: string; photo_url: string } }>(
      'select public.attach_scan_photo($1, $2, $3) as result',
      [scanId, user.id, photoKey],
    );
    expect(attached.rows[0]?.result).toEqual({ status: 'attached', photo_url: photoKey });

    const after = await database.query<{ result: { valid: boolean; verified_count: number } }>('select public.verify_audit_chain() as result');
    expect(after.rows[0]?.result.valid).toBe(true);
    expect(after.rows[0]?.result.verified_count).toBe((before.rows[0]?.result.verified_count ?? 0) + 2);
    const event = await database.query<{ id: string }>('select id from public.audit_log where scan_id = $1 limit 1', [scanId]);
    await expect(database.query("update public.audit_log set action = 'scan.confirmed' where id = $1", [event.rows[0]!.id])).rejects.toThrow('AUDIT_LOG_IS_APPEND_ONLY');
  });

  it('rolls back a scan if the audit-chain append fails', async () => {
    const user = await createUser('Rollback staff');
    const room = await createRoom('Rollback room');
    const scheduleId = await createSchedule(room.id, user.id);
    const scanId = randomUUID();
    const head = await database.query<{ last_sequence: number; last_hash: string }>(
      'select last_sequence, last_hash from public.audit_chain_state where singleton = true',
    );
    await database.query('delete from public.audit_chain_state where singleton = true');
    try {
      await expect(recordScan(scanId, room, scheduleId, user.id, await currentDatabaseTime())).rejects.toThrow('AUDIT_CHAIN_STATE_MISSING');
      const scans = await database.query<{ count: number }>('select count(*)::int as count from public.scans where id = $1', [scanId]);
      expect(scans.rows[0]?.count).toBe(0);
    } finally {
      await database.query(
        `insert into public.audit_chain_state (singleton, last_sequence, last_hash) values (true, $1, $2)
         on conflict (singleton) do update set last_sequence = excluded.last_sequence, last_hash = excluded.last_hash`,
        [head.rows[0]!.last_sequence, head.rows[0]!.last_hash],
      );
    }
  });

  it('preserves effective-dated schedule revisions and blocks rewriting a day after a scan', async () => {
    const user = await createUser('Revision staff');
    const room = await createRoom('Revision room');
    const scheduleId = await createSchedule(room.id, user.id);
    const dates = await database.query<{ today: string; yesterday: string }>(
      'select current_date::text as today, (current_date - 1)::text as yesterday',
    );
    const { today, yesterday } = dates.rows[0]!;

    await database.query("update public.cleaning_schedules set window_end = '23:00:00', effective_from = current_date where id = $1", [scheduleId]);
    await database.query("update public.cleaning_schedules set window_end = '23:59:59.999999' where id = $1", [scheduleId]);
    const revisions = await database.query<{ valid_from: string; valid_until: string | null; window_end: string }>(
      'select valid_from::text, valid_until::text, window_end::text from public.cleaning_schedule_revisions where schedule_id = $1 order by valid_from',
      [scheduleId],
    );
    expect(revisions.rows).toHaveLength(2);
    expect(revisions.rows[0]).toMatchObject({ valid_until: yesterday });
    expect(revisions.rows[1]).toMatchObject({ valid_from: today, valid_until: null, window_end: '23:59:59.999999' });

    await recordScan(randomUUID(), room, scheduleId, user.id, await currentDatabaseTime());
    await expect(database.query("update public.cleaning_schedules set window_end = '22:00:00' where id = $1", [scheduleId])).rejects.toThrow('Cannot rewrite a schedule revision with recorded scans');
  });

  it('enforces staff room ownership, QR-token column secrecy, and no direct scan writes under RLS', async () => {
    const staff = await createUser('RLS staff');
    const otherStaff = await createUser('Other staff');
    const admin = await createUser('RLS admin', 'admin');
    const assignedRoom = await createRoom('Assigned room');
    const unassignedRoom = await createRoom('Unassigned room');
    await createSchedule(assignedRoom.id, staff.id);

    await asAuthenticated(staff.id, async () => {
      const visibleRooms = await database.query<{ id: string }>('select id from public.rooms');
      expect(visibleRooms.rows.map((row) => row.id)).toContain(assignedRoom.id);
      expect(visibleRooms.rows.map((row) => row.id)).not.toContain(unassignedRoom.id);
      const visibleProfiles = await database.query<{ id: string }>('select id from public.profiles');
      expect(visibleProfiles.rows.map((row) => row.id)).toEqual([staff.id]);
      await expect(database.query('select qr_token from public.rooms limit 1')).rejects.toThrow(/permission denied/i);
      await expect(database.query('insert into public.scans (id) values ($1)', [randomUUID()])).rejects.toThrow(/permission denied/i);

      await database.query('insert into public.push_tokens (user_id, expo_push_token) values ($1, $2)', [staff.id, `ExpoPushToken[${randomUUID().replaceAll('-', '')}]`]);
      await expect(database.query(
        'insert into public.push_tokens (user_id, expo_push_token) values ($1, $2)',
        [otherStaff.id, `ExpoPushToken[${randomUUID().replaceAll('-', '')}]`],
      )).rejects.toThrow(/row-level security/i);
    });

    await asAuthenticated(admin.id, async () => {
      const visibleRooms = await database.query<{ id: string }>('select id from public.rooms');
      expect(visibleRooms.rows.map((row) => row.id)).toContain(unassignedRoom.id);
      const visibleProfiles = await database.query<{ id: string }>('select id from public.profiles');
      expect(visibleProfiles.rows.map((row) => row.id)).toContain(otherStaff.id);
    });
  });

  it('leases overdue deliveries once, skips completed occurrences, and rejects non-staff candidates', async () => {
    const staff = await createUser('Push staff');
    const admin = await createUser('Push admin', 'admin');
    const room = await createRoom('Push queue room');
    const scheduleId = await createSchedule(room.id, staff.id);
    const scannedAt = await currentDatabaseTime();
    await recordScan(randomUUID(), room, scheduleId, staff.id, scannedAt);
    await database.query('insert into public.push_tokens (user_id, expo_push_token) values ($1, $2), ($3, $4)', [
      staff.id, `ExpoPushToken[${randomUUID().replaceAll('-', '')}]`,
      admin.id, `ExpoPushToken[${randomUUID().replaceAll('-', '')}]`,
    ]);

    const dates = await database.query<{ today: string; yesterday: string }>(
      'select current_date::text as today, (current_date - 1)::text as yesterday',
    );
    const { today, yesterday } = dates.rows[0]!;
    const candidates = [
      { schedule_id: scheduleId, room_id: room.id, user_id: staff.id, occurrence_date: yesterday },
      { schedule_id: scheduleId, room_id: room.id, user_id: staff.id, occurrence_date: today },
      { schedule_id: scheduleId, room_id: room.id, user_id: admin.id, occurrence_date: yesterday },
    ];

    await asAuthenticated(staff.id, async () => {
      await expect(callClaim([])).rejects.toThrow(/permission denied/i);
    });

    await database.exec('set role service_role');
    try {
      const claimed = await callClaim(candidates);
      expect(claimed).toHaveLength(1);
      expect(claimed[0]).toMatchObject({ user_id: staff.id, occurrence_date: yesterday, status: 'sending', attempt_count: 1 });

      const secondClaim = await callClaim(candidates);
      expect(secondClaim).toHaveLength(0);
      const completedDelivery = await database.query<{ count: number }>(
        'select count(*)::int as count from public.overdue_notification_deliveries where schedule_id = $1 and occurrence_date = $2',
        [scheduleId, today],
      );
      expect(completedDelivery.rows[0]?.count).toBe(0);
      const adminDelivery = await database.query<{ count: number }>(
        'select count(*)::int as count from public.overdue_notification_deliveries where schedule_id = $1 and user_id = $2',
        [scheduleId, admin.id],
      );
      expect(adminDelivery.rows[0]?.count).toBe(0);

      await database.query('update public.overdue_notification_deliveries set lease_expires_at = clock_timestamp() - interval \'1 second\' where id = $1', [claimed[0]!.id]);
      const reclaimed = await callClaim(candidates);
      expect(reclaimed).toHaveLength(1);
      expect(reclaimed[0]).toMatchObject({ id: claimed[0]!.id, status: 'sending', attempt_count: 2 });
    } finally {
      await database.exec('reset role');
    }
  });
});
