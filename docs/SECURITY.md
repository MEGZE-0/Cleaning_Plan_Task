# Security checklist and limits

- [x] Supabase Auth identity validation through `auth.getUser(accessToken)` before protected routes.
- [x] Trusted `profiles.role` checks; staff-only public registration trigger.
- [x] Admin-only endpoints protected in Fastify; staff scan owner identity is token-derived.
- [x] Zod validates endpoint bodies, params and query filters.
- [x] CORS allow-list, Fastify Helmet headers, auth rate limits, safe generic errors.
- [x] Random 256-bit room QR token; secure storage only in assigned mobile cache.
- [x] SQL RLS for direct client reads; direct writes to scans/schedules/rooms/profiles are revoked.
- [x] Private evidence bucket; server file signature, MIME, size, owner and access checks; short-lived signed URLs.
- [x] Scan idempotency and unique schedule occurrence constraints are in PostgreSQL RPC/constraints.
- [x] Audit events are append-only for normal roles and inserted atomically with scan record.
- [x] Client app uses Supabase public anon key only; service key is only in backend/seed config.
- [x] Overdue push enrollment is staff-only and rate-limited; token reassignment requires the same SecureStore installation UUID.
- [x] Delivery queue and lease-claim RPC are service-role-only; Expo access tokens remain backend-only and the worker is disabled by default.

Push text contains the room name and scheduled end time; devices may show it on a lock screen. Keep notification payloads free of employee names, emails, checklists, and proof data.

## Deployment checks still required

- Apply/review migration on a disposable Supabase project and validate RLS policies with staff/admin accounts.
- Configure Auth redirect allow-list and email/password policy; test reset email and deep link.
- Configure private storage bucket, test unauthorized object reads and signed URL expiry.
- Run simultaneous duplicate scan requests against PostgreSQL, verify one scan/one event and conflicting reuse rejection.
- Review database grants/default privileges in the target Supabase project and disable direct table writes as specified.
- Scan client native packages and production deployment artifacts; test device local data at rest and sign-out isolation.

No credentialed Supabase project is available in this session, so those checks are explicitly unverified.
