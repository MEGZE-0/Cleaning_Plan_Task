-- Cleaning Plan Manager core schema. Apply via Supabase CLI or SQL editor in order.
-- All timestamps are timestamptz (UTC). Recurrence dates are interpreted in the configured business timezone.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  email text not null,
  role text not null default 'staff' check (role in ('staff', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) between 1 and 100),
  floor text not null check (char_length(trim(floor)) between 1 and 40),
  qr_token text not null unique check (char_length(qr_token) >= 32),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (name, floor)
);

create table if not exists public.cleaning_schedules (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete restrict,
  assigned_to uuid not null references public.profiles(id) on delete restrict,
  frequency text not null check (frequency in ('daily', 'weekly')),
  days_of_week smallint[] not null default array[1,2,3,4,5,6,7]::smallint[],
  window_start time not null,
  window_end time not null,
  effective_from date not null default (now() at time zone 'Africa/Cairo')::date,
  effective_until date,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (window_start <> window_end),
  check (effective_until is null or effective_until >= effective_from),
  check (cardinality(days_of_week) between 1 and 7),
  check (days_of_week <@ array[1,2,3,4,5,6,7]::smallint[]),
  check (frequency = 'daily' or cardinality(days_of_week) > 0)
);
create index if not exists cleaning_schedules_assigned_active_idx on public.cleaning_schedules (assigned_to, is_active, room_id);
create index if not exists cleaning_schedules_room_active_idx on public.cleaning_schedules (room_id, is_active);

-- Immutable schedule snapshots permit overdue calculations to retain the old recurrence
-- after an administrator changes or deactivates a schedule. Only valid_until is closed.
create table if not exists public.cleaning_schedule_revisions (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.cleaning_schedules(id) on delete restrict,
  room_id uuid not null references public.rooms(id) on delete restrict,
  assigned_to uuid not null references public.profiles(id) on delete restrict,
  frequency text not null check (frequency in ('daily', 'weekly')),
  days_of_week smallint[] not null,
  window_start time not null,
  window_end time not null,
  is_active boolean not null,
  valid_from date not null,
  valid_until date,
  created_at timestamptz not null default now(),
  check (window_start <> window_end),
  check (valid_until is null or valid_until >= valid_from)
);
create index if not exists schedule_revisions_occurrence_idx
  on public.cleaning_schedule_revisions (room_id, assigned_to, valid_from, valid_until) where is_active;
create index if not exists schedule_revisions_schedule_idx
  on public.cleaning_schedule_revisions (schedule_id, valid_from desc);

create table if not exists public.scans (
  id uuid primary key,
  room_id uuid not null references public.rooms(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  schedule_id uuid not null references public.cleaning_schedules(id) on delete restrict,
  occurrence_date date not null,
  schedule_snapshot jsonb not null,
  scanned_at timestamptz not null,
  synced_at timestamptz not null default clock_timestamp(),
  checklist jsonb not null default '{}'::jsonb check (jsonb_typeof(checklist) = 'object'),
  photo_url text,
  qr_token_hash text not null check (char_length(qr_token_hash) = 64),
  created_at timestamptz not null default now(),
  unique (schedule_id, occurrence_date)
);
create index if not exists scans_user_scanned_idx on public.scans (user_id, scanned_at desc, id);
create index if not exists scans_room_scanned_idx on public.scans (room_id, scanned_at desc);
create index if not exists scans_occurrence_idx on public.scans (schedule_id, occurrence_date);

-- A single row serializes audit events across concurrent API calls.
create table if not exists public.audit_chain_state (
  singleton boolean primary key default true check (singleton),
  last_sequence bigint not null default 0 check (last_sequence >= 0),
  last_hash text not null
);
insert into public.audit_chain_state (singleton, last_sequence, last_hash)
values (true, 0, encode(extensions.digest(convert_to('cleaning-plan-audit-v1-genesis', 'UTF8'), 'sha256'), 'hex'))
on conflict (singleton) do nothing;

create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  sequence bigint not null unique check (sequence > 0),
  scan_id uuid not null references public.scans(id) on delete restrict,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  action text not null check (action in ('scan.confirmed', 'scan.photo_attached')),
  created_at timestamptz not null,
  prev_hash text not null check (char_length(prev_hash) = 64),
  hash text not null check (char_length(hash) = 64)
);
create index if not exists audit_log_scan_idx on public.audit_log (scan_id, sequence);
create index if not exists audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

create table if not exists public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  expo_push_token text not null unique,
  device_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Durable, idempotent queue for one overdue alert per schedule, date and assigned staff member.
-- The API claims rows with a short lease so multiple server instances cannot send the same alert concurrently.
create unique index if not exists push_tokens_device_id_idx on public.push_tokens (device_id) where device_id is not null;

create table if not exists public.overdue_notification_deliveries (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.cleaning_schedules(id) on delete restrict,
  room_id uuid not null references public.rooms(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete cascade,
  occurrence_date date not null,
  status text not null default 'pending' check (status in ('pending', 'sending', 'retry', 'sent')),
  attempt_count integer not null default 0 check (attempt_count >= 0),
  available_at timestamptz not null default now(),
  lease_expires_at timestamptz,
  sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (schedule_id, occurrence_date, user_id),
  check ((status = 'sending') = (lease_expires_at is not null)),
  check ((status = 'sent') = (sent_at is not null))
);
create index if not exists overdue_notification_queue_idx
  on public.overdue_notification_deliveries (available_at, created_at)
  where status in ('pending', 'retry', 'sending');

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin new.updated_at := clock_timestamp(); return new; end;
$$;
create trigger profiles_set_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger rooms_set_updated_at before update on public.rooms for each row execute function public.set_updated_at();
create trigger schedules_set_updated_at before update on public.cleaning_schedules for each row execute function public.set_updated_at();
create trigger push_tokens_set_updated_at before update on public.push_tokens for each row execute function public.set_updated_at();
create trigger overdue_notifications_set_updated_at before update on public.overdue_notification_deliveries for each row execute function public.set_updated_at();

-- Public registration cannot choose role: this trigger ignores user metadata.role.
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public, auth, pg_temp as $$
declare display_name text;
begin
  display_name := nullif(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), '');
  if display_name is null then display_name := split_part(coalesce(new.email, 'cleaner'), '@', 1); end if;
  insert into public.profiles (id, name, email, role)
  values (new.id, left(display_name, 120), coalesce(new.email, ''), 'staff')
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_auth_user();

-- Trusted helper avoids recursive profile RLS checks.
create or replace function public.current_profile_role()
returns text language sql stable security definer set search_path = public, pg_temp as $$
  select role from public.profiles where id = auth.uid() limit 1
$$;

create or replace function public.validate_schedule_assignee()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare target_role text;
begin
  select role into target_role from public.profiles where id = new.assigned_to;
  if target_role is distinct from 'staff' then
    raise exception using errcode = '23514', message = 'Schedules can only be assigned to staff profiles';
  end if;
  return new;
end;
$$;
create trigger schedules_validate_assignee before insert or update of assigned_to on public.cleaning_schedules
for each row execute function public.validate_schedule_assignee();

create or replace function public.sync_schedule_revision()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare current_revision public.cleaning_schedule_revisions%rowtype;
  changed boolean;
begin
  if tg_op = 'INSERT' then
    insert into public.cleaning_schedule_revisions
      (schedule_id, room_id, assigned_to, frequency, days_of_week, window_start, window_end, is_active, valid_from, valid_until)
    values (new.id, new.room_id, new.assigned_to, new.frequency, new.days_of_week, new.window_start, new.window_end, new.is_active, new.effective_from, new.effective_until);
    return new;
  end if;
  changed := row(new.room_id, new.assigned_to, new.frequency, new.days_of_week, new.window_start, new.window_end, new.is_active, new.effective_from, new.effective_until)
          is distinct from row(old.room_id, old.assigned_to, old.frequency, old.days_of_week, old.window_start, old.window_end, old.is_active, old.effective_from, old.effective_until);
  if not changed then return new; end if;
  select * into current_revision from public.cleaning_schedule_revisions
    where schedule_id = new.id and valid_until is null order by valid_from desc limit 1 for update;
  if found and current_revision.valid_from >= new.effective_from then
    -- Multiple edits taking effect on the same day replace that day's unused revision.
    if exists (select 1 from public.scans where schedule_id = new.id and occurrence_date >= new.effective_from) then
      raise exception using errcode = '23514', message = 'Cannot rewrite a schedule revision with recorded scans';
    end if;
    update public.cleaning_schedule_revisions set
      room_id = new.room_id, assigned_to = new.assigned_to, frequency = new.frequency, days_of_week = new.days_of_week,
      window_start = new.window_start, window_end = new.window_end, is_active = new.is_active,
      valid_from = new.effective_from, valid_until = new.effective_until
    where id = current_revision.id;
  else
    if found then
      update public.cleaning_schedule_revisions set valid_until = new.effective_from - 1 where id = current_revision.id;
    end if;
    insert into public.cleaning_schedule_revisions
      (schedule_id, room_id, assigned_to, frequency, days_of_week, window_start, window_end, is_active, valid_from, valid_until)
    values (new.id, new.room_id, new.assigned_to, new.frequency, new.days_of_week, new.window_start, new.window_end, new.is_active, new.effective_from, new.effective_until);
  end if;
  return new;
end;
$$;
create trigger schedules_revision_after_insert after insert on public.cleaning_schedules for each row execute function public.sync_schedule_revision();
create trigger schedules_revision_after_update after update of room_id, assigned_to, frequency, days_of_week, window_start, window_end, is_active, effective_from, effective_until
on public.cleaning_schedules for each row execute function public.sync_schedule_revision();

-- Canonical hash serialization: seq|scan UUID|actor UUID|action|UTC timestamp (microseconds)|previous hash.
create or replace function public.audit_event_hash(
  p_sequence bigint, p_scan_id uuid, p_actor_id uuid, p_action text, p_created_at timestamptz, p_prev_hash text
) returns text language sql immutable strict set search_path = public, extensions, pg_temp as $$
  select encode(extensions.digest(convert_to(concat_ws('|', p_sequence::text, p_scan_id::text, p_actor_id::text, p_action,
    to_char(p_created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'), p_prev_hash), 'UTF8'), 'sha256'), 'hex')
$$;

create or replace function public.append_audit_event(p_scan_id uuid, p_actor_id uuid, p_action text)
returns public.audit_log language plpgsql security definer set search_path = public, pg_temp as $$
declare head public.audit_chain_state%rowtype; event public.audit_log%rowtype;
begin
  select * into head from public.audit_chain_state where singleton = true for update;
  if not found then raise exception 'AUDIT_CHAIN_STATE_MISSING'; end if;
  event.sequence := head.last_sequence + 1;
  event.id := gen_random_uuid();
  event.scan_id := p_scan_id;
  event.actor_id := p_actor_id;
  event.action := p_action;
  event.created_at := clock_timestamp();
  event.prev_hash := head.last_hash;
  event.hash := public.audit_event_hash(event.sequence, event.scan_id, event.actor_id, event.action, event.created_at, event.prev_hash);
  insert into public.audit_log (id, sequence, scan_id, actor_id, action, created_at, prev_hash, hash)
  values (event.id, event.sequence, event.scan_id, event.actor_id, event.action, event.created_at, event.prev_hash, event.hash);
  update public.audit_chain_state set last_sequence = event.sequence, last_hash = event.hash where singleton = true;
  return event;
end;
$$;

-- Resolve all matching local schedule occurrences. Overnight windows attach their after-midnight
-- portion to the prior local schedule date. Empty result means no eligible assignment at scan time.
create or replace function public.find_scan_occurrences(p_room_id uuid, p_user_id uuid, p_scanned_at timestamptz, p_timezone text)
returns table(schedule_id uuid, occurrence_date date, assigned_to uuid, frequency text, days_of_week smallint[], window_start time, window_end time)
language sql stable security definer set search_path = public, pg_temp as $$
  with local_time as (
    select (p_scanned_at at time zone p_timezone)::date as local_date,
           (p_scanned_at at time zone p_timezone)::time as local_clock
  ), candidates as (
    select r.*, l.local_date, l.local_clock,
      case
        when r.window_end > r.window_start then l.local_date
        when l.local_clock >= r.window_start then l.local_date
        when l.local_clock <= r.window_end then l.local_date - 1
        else null
      end as occurrence_day
    from public.cleaning_schedule_revisions r cross join local_time l
    where r.room_id = p_room_id and r.assigned_to = p_user_id and r.is_active
  )
  select c.schedule_id, c.occurrence_day, c.assigned_to, c.frequency, c.days_of_week, c.window_start, c.window_end
  from candidates c
  where c.occurrence_day is not null
    and c.occurrence_day between c.valid_from and coalesce(c.valid_until, 'infinity'::date)
    and (c.frequency = 'daily' or extract(isodow from c.occurrence_day)::smallint = any(c.days_of_week))
    and ((c.window_end > c.window_start and c.local_clock between c.window_start and c.window_end)
      or (c.window_end < c.window_start and (c.local_clock >= c.window_start or c.local_clock <= c.window_end)))
  order by c.window_start, c.window_end, c.schedule_id
$$;

create or replace function public.record_cleaning_scan(
  p_scan_id uuid, p_qr_token text, p_scanned_at timestamptz, p_checklist jsonb, p_user_id uuid, p_timezone text default 'Africa/Cairo'
) returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  existing public.scans%rowtype;
  target_room public.rooms%rowtype;
  user_role text;
  eligible record;
  eligible_count integer;
  head public.audit_chain_state%rowtype;
  inserted_scan public.scans%rowtype;
  token_digest text;
begin
  if p_scan_id is null or p_user_id is null or p_qr_token is null or char_length(p_qr_token) < 32 then
    raise exception using errcode = 'P0001', message = 'INVALID_SCAN';
  end if;
  if p_scanned_at is null or p_scanned_at > clock_timestamp() + interval '5 minutes' or p_scanned_at < clock_timestamp() - interval '30 days' then
    raise exception using errcode = 'P0001', message = 'INVALID_SCAN_TIMESTAMP';
  end if;
  if p_checklist is null then p_checklist := '{}'::jsonb; end if;
  if jsonb_typeof(p_checklist) <> 'object' then raise exception using errcode = 'P0001', message = 'INVALID_CHECKLIST'; end if;
  select role into user_role from public.profiles where id = p_user_id;
  if user_role is distinct from 'staff' then raise exception using errcode = 'P0001', message = 'STAFF_ONLY'; end if;
  token_digest := encode(extensions.digest(convert_to(p_qr_token, 'UTF8'), 'sha256'), 'hex');

  -- Fast duplicate path; repeat after acquiring the serialized head lock to close the race.
  select * into existing from public.scans where id = p_scan_id;
  if found then
    if existing.user_id = p_user_id and existing.qr_token_hash = token_digest and existing.scanned_at = p_scanned_at and existing.checklist = p_checklist then
      return jsonb_build_object('status', 'existing', 'scan', jsonb_build_object('id', existing.id, 'room_id', existing.room_id, 'user_id', existing.user_id, 'schedule_id', existing.schedule_id, 'occurrence_date', existing.occurrence_date, 'scanned_at', existing.scanned_at, 'synced_at', existing.synced_at, 'checklist', existing.checklist, 'photo_url', existing.photo_url));
    end if;
    raise exception using errcode = 'P0001', message = 'SCAN_ID_CONFLICT';
  end if;

  select * into target_room from public.rooms where qr_token = p_qr_token;
  if not found then raise exception using errcode = 'P0001', message = 'INVALID_QR'; end if;
  if not target_room.is_active then raise exception using errcode = 'P0001', message = 'ROOM_INACTIVE'; end if;

  select count(*) into eligible_count from public.find_scan_occurrences(target_room.id, p_user_id, p_scanned_at, p_timezone);
  if eligible_count = 0 then raise exception using errcode = 'P0001', message = 'NOT_ASSIGNED_OR_OUTSIDE_SCHEDULE'; end if;
  if eligible_count > 1 then raise exception using errcode = 'P0001', message = 'AMBIGUOUS_SCHEDULE'; end if;
  select * into eligible from public.find_scan_occurrences(target_room.id, p_user_id, p_scanned_at, p_timezone) limit 1;

  -- Serialize all creation and audit-chain writes. The second lookup handles concurrent retries.
  select * into head from public.audit_chain_state where singleton = true for update;
  select * into existing from public.scans where id = p_scan_id;
  if found then
    if existing.user_id = p_user_id and existing.qr_token_hash = token_digest and existing.scanned_at = p_scanned_at and existing.checklist = p_checklist then
      return jsonb_build_object('status', 'existing', 'scan', jsonb_build_object('id', existing.id, 'room_id', existing.room_id, 'user_id', existing.user_id, 'schedule_id', existing.schedule_id, 'occurrence_date', existing.occurrence_date, 'scanned_at', existing.scanned_at, 'synced_at', existing.synced_at, 'checklist', existing.checklist, 'photo_url', existing.photo_url));
    end if;
    raise exception using errcode = 'P0001', message = 'SCAN_ID_CONFLICT';
  end if;
  if exists (select 1 from public.scans where schedule_id = eligible.schedule_id and occurrence_date = eligible.occurrence_date) then
    raise exception using errcode = 'P0001', message = 'OCCURRENCE_ALREADY_COMPLETED';
  end if;

  insert into public.scans (id, room_id, user_id, schedule_id, occurrence_date, schedule_snapshot, scanned_at, checklist, qr_token_hash)
  values (p_scan_id, target_room.id, p_user_id, eligible.schedule_id, eligible.occurrence_date,
    jsonb_build_object('schedule_id', eligible.schedule_id, 'room_id', target_room.id, 'assigned_to', eligible.assigned_to,
      'frequency', eligible.frequency, 'days_of_week', eligible.days_of_week, 'window_start', eligible.window_start, 'window_end', eligible.window_end),
    p_scanned_at, p_checklist, token_digest)
  returning * into inserted_scan;
  perform public.append_audit_event(inserted_scan.id, p_user_id, 'scan.confirmed');
  return jsonb_build_object('status', 'created', 'scan', jsonb_build_object('id', inserted_scan.id, 'room_id', inserted_scan.room_id, 'user_id', inserted_scan.user_id, 'schedule_id', inserted_scan.schedule_id, 'occurrence_date', inserted_scan.occurrence_date, 'scanned_at', inserted_scan.scanned_at, 'synced_at', inserted_scan.synced_at, 'checklist', inserted_scan.checklist, 'photo_url', inserted_scan.photo_url));
end;
$$;

create or replace function public.attach_scan_photo(p_scan_id uuid, p_user_id uuid, p_storage_key text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare target public.scans%rowtype; actor_role text;
begin
  if p_user_id is null or p_scan_id is null or p_storage_key is null
     or p_storage_key !~ ('^' || p_user_id::text || '/' || p_scan_id::text || '/[0-9a-f]{64}[.](jpg|png|webp)$') then
    raise exception using errcode = 'P0001', message = 'INVALID_STORAGE_KEY';
  end if;
  select role into actor_role from public.profiles where id = p_user_id;
  select * into target from public.scans where id = p_scan_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'SCAN_NOT_FOUND'; end if;
  if target.user_id <> p_user_id or actor_role <> 'staff' then raise exception using errcode = 'P0001', message = 'PHOTO_FORBIDDEN'; end if;
  if target.photo_url is not distinct from p_storage_key then
    return jsonb_build_object('status', 'existing', 'photo_url', target.photo_url);
  end if;
  if target.photo_url is not null then
    raise exception using errcode = 'P0001', message = 'PHOTO_ALREADY_ATTACHED';
  end if;
  update public.scans set photo_url = p_storage_key where id = p_scan_id returning * into target;
  perform public.append_audit_event(p_scan_id, p_user_id, 'scan.photo_attached');
  return jsonb_build_object('status', 'attached', 'photo_url', target.photo_url);
end;
$$;

create or replace function public.verify_audit_chain()
returns jsonb language plpgsql security definer set search_path = public, extensions, pg_temp as $$
declare
  event public.audit_log%rowtype;
  expected_prev text := encode(extensions.digest(convert_to('cleaning-plan-audit-v1-genesis', 'UTF8'), 'sha256'), 'hex');
  expected_hash text;
  verified_count bigint := 0;
  head public.audit_chain_state%rowtype;
  invalid_id uuid := null;
  invalid_reason text := null;
begin
  -- Locking the head makes the event scan and final-head comparison one stable view
  -- relative to concurrent appenders, which take this row FOR UPDATE.
  select * into head from public.audit_chain_state where singleton = true for share;
  if not found then
    return jsonb_build_object('valid', false, 'verified_count', 0, 'verified_at', clock_timestamp(),
      'first_invalid_id', null, 'reason', 'Audit chain head row is missing', 'head_sequence', null, 'head_hash', null);
  end if;
  for event in select * from public.audit_log order by sequence asc loop
    if event.prev_hash <> expected_prev then invalid_id := event.id; invalid_reason := 'Previous hash does not match the preceding event'; exit; end if;
    expected_hash := public.audit_event_hash(event.sequence, event.scan_id, event.actor_id, event.action, event.created_at, event.prev_hash);
    if event.hash <> expected_hash then invalid_id := event.id; invalid_reason := 'Event hash does not match its canonical fields'; exit; end if;
    if event.sequence <> verified_count + 1 then invalid_id := event.id; invalid_reason := 'Audit sequence contains a gap or duplicate'; exit; end if;
    expected_prev := event.hash;
    verified_count := verified_count + 1;
  end loop;
  if invalid_id is null and (head.last_sequence <> verified_count or head.last_hash <> expected_prev) then
    invalid_reason := 'Audit chain head does not match stored events (possible tail truncation or inconsistent checkpoint)';
  end if;
  return jsonb_build_object('valid', invalid_id is null and invalid_reason is null, 'verified_count', verified_count,
    'verified_at', clock_timestamp(), 'first_invalid_id', invalid_id, 'reason', invalid_reason,
    'head_sequence', head.last_sequence, 'head_hash', head.last_hash);
end;
$$;

-- Atomically enqueue and lease currently-overdue notification candidates. Candidates are
-- supplied by the trusted API after business-timezone recurrence evaluation; delivery itself
-- happens outside the transaction. Expired leases can be reclaimed after a worker crash.
create or replace function public.claim_overdue_notification_deliveries(p_candidates jsonb, p_lease_seconds integer default 300)
returns setof public.overdue_notification_deliveries
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_candidates is null or jsonb_typeof(p_candidates) <> 'array' then
    raise exception using errcode = '22023', message = 'OVERDUE_CANDIDATES_MUST_BE_ARRAY';
  end if;
  if jsonb_array_length(p_candidates) > 500 then
    raise exception using errcode = '22023', message = 'TOO_MANY_OVERDUE_CANDIDATES';
  end if;

  insert into public.overdue_notification_deliveries (schedule_id, room_id, user_id, occurrence_date)
  select distinct candidate.schedule_id, candidate.room_id, candidate.user_id, candidate.occurrence_date
  from jsonb_to_recordset(p_candidates) as candidate(
    schedule_id uuid, room_id uuid, user_id uuid, occurrence_date date
  )
  where candidate.schedule_id is not null and candidate.room_id is not null
    and candidate.user_id is not null and candidate.occurrence_date is not null
    and exists (select 1 from public.profiles profile where profile.id = candidate.user_id and profile.role = 'staff')
    and exists (select 1 from public.push_tokens token where token.user_id = candidate.user_id)
    and not exists (select 1 from public.scans scan where scan.schedule_id = candidate.schedule_id and scan.occurrence_date = candidate.occurrence_date)
  on conflict (schedule_id, occurrence_date, user_id) do nothing;

  return query
  with candidate_keys as materialized (
    select distinct candidate.schedule_id, candidate.room_id, candidate.user_id, candidate.occurrence_date
    from jsonb_to_recordset(p_candidates) as candidate(
      schedule_id uuid, room_id uuid, user_id uuid, occurrence_date date
    )
    where candidate.schedule_id is not null and candidate.room_id is not null
      and candidate.user_id is not null and candidate.occurrence_date is not null
  ), available as (
    select delivery.id
    from public.overdue_notification_deliveries delivery
    join candidate_keys candidate
      on candidate.schedule_id = delivery.schedule_id
      and candidate.occurrence_date = delivery.occurrence_date
      and candidate.user_id = delivery.user_id
    where (
      (delivery.status in ('pending', 'retry') and delivery.available_at <= clock_timestamp())
      or (delivery.status = 'sending' and delivery.lease_expires_at <= clock_timestamp())
    )
    and exists (select 1 from public.profiles profile where profile.id = delivery.user_id and profile.role = 'staff')
    and exists (select 1 from public.push_tokens token where token.user_id = delivery.user_id)
    and not exists (select 1 from public.scans scan where scan.schedule_id = delivery.schedule_id and scan.occurrence_date = delivery.occurrence_date)
    order by delivery.available_at, delivery.created_at
    for update of delivery skip locked
    limit 500
  )
  update public.overdue_notification_deliveries delivery
  set status = 'sending',
      attempt_count = delivery.attempt_count + 1,
      lease_expires_at = clock_timestamp() + make_interval(secs => least(greatest(coalesce(p_lease_seconds, 300), 30), 600)),
      updated_at = clock_timestamp()
  from available
  where delivery.id = available.id
  returning delivery.*;
end;
$$;

-- Audit records are append-only through ordinary database roles, including service operations.
create or replace function public.reject_audit_mutation()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin raise exception 'AUDIT_LOG_IS_APPEND_ONLY' using errcode = '55000'; end;
$$;
create trigger audit_log_no_update before update or delete on public.audit_log for each row execute function public.reject_audit_mutation();

-- RLS is defense in depth for direct Supabase clients. Fastify uses the service key only after
-- verifying the JWT and performing explicit ownership/role checks.
alter table public.profiles enable row level security;
alter table public.rooms enable row level security;
alter table public.cleaning_schedules enable row level security;
alter table public.cleaning_schedule_revisions enable row level security;
alter table public.scans enable row level security;
alter table public.audit_log enable row level security;
alter table public.audit_chain_state enable row level security;
alter table public.scans replica identity full;
do $$
begin
  alter publication supabase_realtime add table public.scans;
exception
  when duplicate_object then null;
  when undefined_object then raise notice 'Supabase Realtime publication not present; add public.scans to supabase_realtime manually to enable live updates.';
end $$;
alter table public.push_tokens enable row level security;
alter table public.overdue_notification_deliveries enable row level security;

create policy profiles_self_or_admin_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.current_profile_role() = 'admin');
create policy rooms_assigned_or_admin_read on public.rooms for select to authenticated
  using (public.current_profile_role() = 'admin' or (is_active and exists (
    select 1 from public.cleaning_schedules s where s.room_id = rooms.id and s.assigned_to = auth.uid() and s.is_active
  )));
create policy schedules_assigned_or_admin_read on public.cleaning_schedules for select to authenticated
  using (assigned_to = auth.uid() or public.current_profile_role() = 'admin');
create policy schedule_revisions_assigned_or_admin_read on public.cleaning_schedule_revisions for select to authenticated
  using (assigned_to = auth.uid() or public.current_profile_role() = 'admin');
create policy scans_owner_or_admin_read on public.scans for select to authenticated
  using (user_id = auth.uid() or public.current_profile_role() = 'admin');
create policy audit_admin_read on public.audit_log for select to authenticated
  using (public.current_profile_role() = 'admin');
create policy push_tokens_owner_manage on public.push_tokens for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Notification delivery rows are intentionally invisible to end-user JWTs.

-- Clients cannot see room QR secrets or write privileged records directly.
revoke all on public.profiles, public.rooms, public.cleaning_schedules, public.cleaning_schedule_revisions,
  public.scans, public.audit_log, public.push_tokens, public.audit_chain_state,
  public.overdue_notification_deliveries from anon, authenticated;
grant all on public.overdue_notification_deliveries to service_role;
grant select (id, name, email, role, created_at, updated_at) on public.profiles to authenticated;
grant select (id, name, floor, is_active, created_at, updated_at) on public.rooms to authenticated;
grant select on public.cleaning_schedules, public.cleaning_schedule_revisions, public.scans, public.audit_log to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.current_profile_role() from public, anon;
grant execute on function public.current_profile_role() to authenticated;
revoke all on function public.find_scan_occurrences(uuid, uuid, timestamptz, text) from public, anon, authenticated;
revoke all on function public.append_audit_event(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.record_cleaning_scan(uuid, text, timestamptz, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function public.attach_scan_photo(uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.verify_audit_chain() from public, anon, authenticated;
revoke all on function public.claim_overdue_notification_deliveries(jsonb, integer) from public, anon, authenticated;
grant execute on function public.record_cleaning_scan(uuid, text, timestamptz, jsonb, uuid, text) to service_role;
grant execute on function public.attach_scan_photo(uuid, uuid, text) to service_role;
grant execute on function public.verify_audit_chain() to service_role;
grant execute on function public.claim_overdue_notification_deliveries(jsonb, integer) to service_role;

-- Private evidence bucket: no authenticated direct read/write policy. Fastify validates ownership,
-- uploads with service credentials, and returns short-lived signed URLs after authorization.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cleaning-proof', 'cleaning-proof', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = array['image/jpeg','image/png','image/webp'];
-- Do not add broad storage.objects policies for authenticated. The backend service role is the sole access path.
