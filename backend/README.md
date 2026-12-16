# Fastify API

Node.js 22 / Fastify 5 TypeScript API. The service validates Supabase access tokens with `auth.getUser(token)`, reads trusted `profiles.role` using a backend-only service key, and performs explicit authorization before privileged database/storage operations.

## Configure and run

```bash
cp .env.example .env
# Fill SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY locally
npm run dev --workspace=backend
```

The API binds to `0.0.0.0`, default port 3000. Production must use HTTPS, set a narrow comma-separated `CORS_ORIGINS`, and provide secrets through the deployment secret manager (not a committed file). Forwarded client-IP headers are ignored by default; set `TRUSTED_PROXY_ADDRESSES` to exact proxy IPs/CIDRs only when Fastify is behind a controlled reverse proxy. `BUSINESS_TIMEZONE` defaults to `Africa/Cairo`; `MAX_UPLOAD_BYTES` defaults to 8 MiB. Auth reset deep links must be allow-listed in Supabase and configured in `PASSWORD_RESET_REDIRECT_URL`.

## Main capabilities

- Supabase Auth register/login/refresh/forgot/complete reset and `/auth/me`.
- Staff-scoped assigned rooms, schedules, scan submissions and history.
- Admin-only rooms/QR, schedule management, staff, dashboard metrics, proof, overdue/missed and audit endpoints.
- `POST /scans/sync` reports independent item outcomes. Scan transactions and the hash-chain event are implemented by `record_cleaning_scan` PostgreSQL RPC, not by frontend state.
- Private image uploads use file signatures, MIME/size limits, owner checks, checksum-named paths, and 60-second signed links.
- CSV/PDF generation happens server-side. CSV escapes values and neutralizes formula-prefixed cells.
- Optional in-process overdue-alert worker evaluates business-local recurrence and sends Expo Push messages through a lease-backed database queue. It is disabled unless explicitly enabled.

## Overdue push worker

Apply the migration first, then set `ENABLE_OVERDUE_NOTIFICATIONS=true` and (optionally) `OVERDUE_NOTIFICATION_INTERVAL_MS=60000`. Each worker checks recent schedule occurrences, atomically claims candidates through `claim_overdue_notification_deliveries`, and sends to currently registered staff devices. Expired leases are retried, provider failures use bounded exponential backoff, and Expo `DeviceNotRegistered` tokens are deleted. Multiple API instances share the Postgres claim queue.

The staff app requires a linked Expo EAS project, `EXPO_PUBLIC_EAS_PROJECT_ID`, native APNs/FCM credentials, and permission/opt-in from Profile. `EXPO_PUSH_ACCESS_TOKEN` is optional backend-only configuration. Expo acceptance and the database update cannot be one transaction; a crash between them can result in a duplicate alert after the lease expires. No live push delivery has been verified in this repository-only environment.

## Tests and builds

```bash
npm run typecheck --workspace=backend
npm test --workspace=backend
npm run build --workspace=backend
```

Fastify route tests stub Supabase SDK boundaries; they verify validation, token rejection, staff/admin boundaries, consistent rate-limit errors, and batch partial results. Schedule/overdue selection, Expo batch ticket mapping and retry classification, audit serialization, CSV and PDF logic have unit tests. `tests/postgres.integration.test.ts` executes the migration and seed in PGlite with minimal Auth/Storage stubs, then exercises selected RLS, scan/audit/photo RPC, and lease-claim flows. It does not replace hosted Supabase, native concurrency or provider-delivery verification.

## API contract

See root [`API_CONTRACT.md`](../API_CONTRACT.md). Standard errors are JSON `{statusCode,error,message}`. Auth endpoints are rate-limited, Fastify security headers and CORS are configured, and uploads are capped.

## Security boundaries

- The service-role key is accepted only in backend configuration and must never be added to `dashboard/.env` or `mobile/.env`.
- Do not trust `user_id` from a request: scan identity is derived from the validated token. RPC receives a server-derived owner ID and independently checks the profile role, room QR, active schedule revision and occurrence window.
- Public registration always yields `staff` through a database trigger. Administrator promotion is an operator/seed action only.
- RLS protects direct Supabase reads. The API's service-role queries bypass RLS, so every staff/admin/owner check is explicit in route handlers and transactional SQL functions.
- Scan timestamps are device supplied; server bounds future skew to five minutes and history to 30 days, but a compromised device can still falsify time within that bound.
- The audit chain detects altered event fields/link breaks and compares the DB head. Privileged DB control can rewrite the whole chain or truncate the tail and reset the head. Export signed/external checkpoints if stronger assurance is required.

## Seed test accounts

Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_STAFF_EMAIL`, and `SEED_STAFF_PASSWORD` in a non-production backend `.env`. Each password must be at least 12 characters. `npm run seed` (from the repository root) creates actual confirmed Supabase Auth users via the Auth Admin API, assigns one profile admin, creates at least ten stable demo rooms and daily schedules, and writes a week of idempotent scans plus missed occurrences. Never use development fixture accounts in production.
