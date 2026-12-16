# Implementation plan and completion checklist

## Phase 1 — foundation: complete
- [x] npm workspaces, strict TypeScript, lockfile, ignore rules, env templates and project documentation.
- [x] Backend, mobile and dashboard source trees and API contract.

## Phase 2 — data and security: implemented, live apply blocked
- [x] Profiles, rooms, schedules/revisions, scans, audit chain state/log, push-token table and indexes; PGlite executes migration and repeatable SQL seed in tests.
- [x] RLS, role/ownership policy, direct-write revocation, private proof bucket and constraints.
- [x] Transactional scan and audit RPC, hash verification, private-photo attachment RPC.
- [x] Service-only overdue-delivery queue with idempotent schedule/date/staff keys, concurrent lease claiming and retry fields.
- [x] Auth Admin-backed development seed script and non-production setup instructions.
- [ ] Apply migration and validate RLS/RPC/Storage against disposable Supabase (credentials/CLI unavailable).

## Phase 3 — backend: complete locally
- [x] Fastify config, trusted Supabase JWT/profile checks, Zod validation, staff/admin guards.
- [x] Auth, room/schedule, scan/sync/photo/history, staff, stats, report, audit, settings and staff-scoped push-token routes.
- [x] Recurrence, business-timezone ranges, PDF/CSV, upload checks and error classification.
- [x] Optional Expo Push worker with bounded polling, multi-instance-safe claim leases, token pruning, retries and explicit opt-in configuration.
- [x] Typecheck, backend tests, and production TypeScript build.

## Phase 4 — mobile: complete at source/static-bundle level
- [x] Expo Router auth/session flow, SecureStore session and generated SQLCipher config.
- [x] Assigned rooms, Expo Camera QR scanner, checklist and optional evidence photo.
- [x] Owner-isolated durable queue, idempotent per-item sync, bounded retry, foreground/reconnect retry and upload progress.
- [x] History/profile/connectivity/theme state and four tabs.
- [x] Staff opt-in for overdue alerts, SecureStore installation identity, token registration, logout best-effort removal and alert-tap navigation.
- [x] Typecheck, mobile logic tests, Android/iOS Expo JS exports, and `prebuild --no-install` on both platforms.
- [ ] Native compiler/device and physical airplane-mode acceptance (not available).

## Phase 5 — dashboard: complete locally
- [x] Supabase-authenticated administrator login; API confirms trusted admin role.
- [x] Overview, rooms/QR, recurring schedules, staff, proof, overdue, audit and settings pages.
- [x] Real API PDF/CSV export, business-timezone dates, Realtime refresh/polling fallback, theme, accessible states.
- [x] Typecheck, 4 tests and production Vite build.

## Phase 6–8 — quality, integration and submission
- [x] `npm run typecheck`, `npm test`, `npm run build`; 53 tests pass, including PGlite database/RLS/RPC integration.
- [x] `npm audit --json` reports zero vulnerabilities; SQL top-level parser accepts migration/seed statements.
- [ ] Apply migration, run Auth-backed seed and test hosted RLS/transaction concurrency/Storage/Realtime end-to-end.
- [ ] Record physical-device walkthrough and one Strength Showcase; scripts are present, videos are not fabricated.
- [x] Update project status, requirements ledger, test results and handoff with exact verified/unverified boundaries.
