-- Development-only fixture SQL. Do not run in production.
-- No Auth users are forged here. Run `npm run seed` from repository root to create/test actual
-- Supabase Auth accounts and idempotent server-confirmed scan history.
with seed(name, floor) as (
  values
    ('Reception East','1'), ('Meeting Suite A','1'), ('Meeting Suite B','1'), ('Open Office North','1'),
    ('Open Office South','2'), ('Break Room','2'), ('Washroom North','2'), ('Washroom South','3'),
    ('Training Room 1','3'), ('Training Room 2','3')
)
insert into public.rooms (name, floor, qr_token)
select seed.name, seed.floor, encode(extensions.gen_random_bytes(32), 'hex') from seed
on conflict (name, floor) do nothing;

do $$
declare staff_id uuid;
begin
  select id into staff_id from public.profiles where role = 'staff' order by created_at asc limit 1;
  if staff_id is null then
    raise notice 'No staff Auth profile exists yet. Ten rooms were inserted. Run `npm run seed` after setting SEED_STAFF_EMAIL and credentials to create schedules and actual Auth-backed history.';
    return;
  end if;
  with numbered as (
    select r.id, r.name, r.floor, row_number() over (order by r.floor, r.name) as seq
    from public.rooms r where r.name in ('Reception East','Meeting Suite A','Meeting Suite B','Open Office North','Open Office South','Break Room','Washroom North','Washroom South','Training Room 1','Training Room 2')
  )
  insert into public.cleaning_schedules (room_id, assigned_to, frequency, days_of_week, window_start, window_end, effective_from)
  select n.id, staff_id, 'daily', array[1,2,3,4,5,6,7]::smallint[],
         make_time(8 + ((n.seq::int - 1) % 4), 0, 0), make_time(10 + ((n.seq::int - 1) % 4), 0, 0),
         (now() at time zone 'Africa/Cairo')::date - 7
  from numbered n
  where not exists (
    select 1 from public.cleaning_schedules s where s.room_id = n.id and s.assigned_to = staff_id
      and s.frequency = 'daily' and s.window_start = make_time(8 + ((n.seq::int - 1) % 4), 0, 0)
  );
end $$;
