# Cleaning Plan Manager — requirements ledger

Source brief remains authoritative. Source implementation, automated tests, static exports, and live infrastructure verification are tracked separately; status does not imply an unrun integration.

| Area | Required capability | Status |
|---|---|---|
| Foundation | Expo mobile / Fastify API / Vite dashboard, TypeScript, docs and env templates | TESTED — all workspace typechecks and local builds pass |
| Authentication | Supabase Auth, secure session handling, staff/admin role checks, JWT application-role claim, reset flow | IMPLEMENTED; mocked routes and SQL hook tested; live sign-in, claim issuance and recovery require a configured Supabase project |
| Database | PostgreSQL migration, constraints, indexes, RLS, private evidence storage | PGlite runtime-tested for migration, seed, selected RLS/RPC flows with minimal Auth/Storage stubs; not applied to hosted Supabase |
| Rooms/schedules | Room CRUD, random QR tokens, recurrence CRUD and employee assignment | IMPLEMENTED; services/recurrence unit tested; live RLS/database not verified |
| Scans | Camera QR validation, staff authorization, idempotent transactional writes, audit event | IMPLEMENTED; API boundary mocked; scan RPC/transaction not live-tested |
| Offline mobile | SQLCipher persistent queue, owner isolation, bounded retry, automatic batch sync | IMPLEMENTED; helper logic tested and both platform JS bundles exported; physical-device behavior not verified |
| History | Paginated server history, optional checklist/photo visibility, queued-item status | IMPLEMENTED; live data not verified |
| Evidence | Private image upload, ownership/signature/size checks, signed URL access | IMPLEMENTED; Storage integration not verified |
| Reports | Due/overdue/missed occurrences, real PDF/CSV, formula-safe CSV | IMPLEMENTED; generator unit tested; live database export not verified |
| Audit | Append-only SHA-256 chain, transactional insertion, stable verification and UI | IMPLEMENTED; hash logic unit tested; SQL functions not executed |
| Dashboard | Real metrics, room/schedule/staff/proof/overdue/audit views | TESTED at typecheck/build/test level; live data not verified |
| Realtime | Admin scan/proof refresh through Supabase Realtime with polling fallback | IMPLEMENTED; publication migration not applied, so live channel not verified |
| Push | Notify assigned staff when schedule is overdue | IMPLEMENTED BONUS — staff opt-in/token transfer controls, Expo client, leased database queue, retry worker; live provider/device delivery unverified |
| Seed/setup | Auth Admin-backed users, at least 10 rooms/schedules/history, docs | IMPLEMENTED; not run against a Supabase project |
| Automated checks | Typechecks, workspace tests, backend/dashboard builds, Expo static exports | TESTED — 54 tests, all typechecks/builds pass |
| Submission | Walkthrough and Strength Showcase scripts; actual recordings | SCRIPTS IMPLEMENTED; VIDEOS NOT RECORDED |

Status meanings: NOT STARTED, IN PROGRESS, IMPLEMENTED (source exists), TESTED (the stated local checks executed), VERIFIED (end-to-end against configured infrastructure), BLOCKED. Exact command results and boundaries are in `TEST_RESULTS.md`.
