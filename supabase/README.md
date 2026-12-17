# Supabase configuration

## 1. Create a project and obtain keys

From the Supabase project settings, copy the project URL, public anon key, and **service-role key**. Put them in `backend/.env` only where appropriate. Public anon key can be used in client apps. Service-role key bypasses RLS: keep it backend/seed-only, do not commit it, and rotate it if exposed.

## 2. Apply migrations

Install the Supabase CLI for your platform, authenticate locally, link the project, and push migrations:

```bash
supabase login
supabase link --project-ref YOUR_PROJECT_REF
supabase db push
```

Alternatively, run the SQL files in `supabase/migrations` in filename order in the SQL editor. The migrations create profiles and the Auth trigger, rooms, schedules, scans, the audit chain, the overdue notification queue, RLS policies, private Storage, and the access token hook. They require Supabase Auth and Storage schemas and roles.

## 3. Auth configuration

- Enable email/password sign-in.
- In Authentication → Hooks, enable the [Custom Access Token Hook](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook) and select `public.add_application_role_to_token`. Sign in again to obtain a token with `user_role`. Live authorization checks use the current database profile.
- Configure email confirmation and password policy (minimum 12 characters recommended).
- Add dashboard and native deep-link redirect URLs to Auth's allowed redirect URL list, including `cleaningplan:///reset-password` for a development build.
- Set `PASSWORD_RESET_REDIRECT_URL` on the backend to the registered app deep link. For web/admin password recovery, configure and test a separate approved redirect.
- The `on_auth_user_created` trigger creates a staff profile. It ignores `user_metadata.role`; never expose admin promotion in a public form.

## 4. Private Storage

The migration creates bucket `cleaning-proof`, private, with JPEG/PNG/WEBP and an 8 MiB limit. No broad authenticated object policy is added. Fastify's service role is the only object access path; the API verifies scan ownership and content signature before upload. Admin/owner access uses 60-second signed URLs. Keep the bucket private; do not toggle public access or add `USING (true)` policies.

## 5. Overdue push alerts

Push delivery is optional and disabled until the backend is configured with `ENABLE_OVERDUE_NOTIFICATIONS=true`. The migration creates the lease-backed, service-role-only delivery queue and atomic `claim_overdue_notification_deliveries` RPC; no client can read or claim work. See `backend/README.md` for worker settings. The mobile app also needs a linked EAS project, `EXPO_PUBLIC_EAS_PROJECT_ID`, APNs/FCM credentials, notification permission and staff opt-in. Test real delivery in a development build before enabling in production.

## 6. Development users and fixtures

`supabase/seed.sql` inserts ten rooms using cryptographically random tokens and will add schedule rows if a staff profile already exists. It never forges `auth.users` records. For full repeatable data, configure four `SEED_*` variables in `backend/.env` and run `npm run seed` from repository root. The authorized Auth Admin API creates real test accounts and the script creates a week of server-confirmed records (including intentionally missed occurrences). Run only against a non-production project.

## 7. RLS overview

- Profiles: user can read self; admin can read all; clients cannot write role/profile rows.
- Rooms: admins or staff assigned by schedule can read non-secret room fields; QR tokens are not granted to direct clients.
- Schedules and revisions: assigned staff/admin read; direct writes are denied.
- Scans: owner/admin read; API RPC performs writes.
- Audit log: admin read only, no client insert/update/delete; mutation trigger is append-only.
- Push tokens: owner-scoped direct access; the overdue-delivery queue is service-role-only with no client policies.
- Storage: private with no authenticated direct object access.

Fastify uses service privileges after validating JWTs and checking roles/ownership explicitly. RLS is a second boundary, not a substitute for those checks.

## 8. Audit limitations

The database serializes chain writes by locking `audit_chain_state`. Each scan plus initial `scan.confirmed` event commits atomically. Verification recalculates hashes, checks sequence and previous-link integrity, and compares the stored head. The design is tamper-evident for normal in-place modification, not absolutely tamper-proof: a privileged operator able to alter both log and head can rewrite history; tail truncation needs an independently retained checkpoint to detect reliably.
