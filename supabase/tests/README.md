# Database integration checks

## Local PostgreSQL-compatible tests

`npm test` runs `backend/tests/postgres.integration.test.ts` in PGlite, an embedded PostgreSQL-compatible WASM runtime. The test bootstrap supplies minimal `auth.users`, `auth.uid()`, `storage.buckets`, and Supabase role stubs, then executes the real migration and SQL seed. It verifies repeatable room/schedule fixtures, staff/admin RLS and grants, effective-dated schedule revisions, scan idempotency/rollback, photo/audit RPCs, and overdue-queue lease/reclaim behavior. These tests exercise PostgreSQL SQL and PL/pgSQL locally, but are not a Supabase emulator and do not validate hosted extension/version settings, Auth/Storage services, concurrent connections, or Realtime.

## Still required against disposable Supabase

Apply migrations in a disposable project and run the acceptance scenarios in root `TEST_RESULTS.md` before production. Specifically verify direct staff/admin RLS with real JWTs, simultaneous duplicate `record_cleaning_scan` calls, schedule revision effective dates, private bucket reads, hash tamper detection (including concurrent verification/appends), and export route authorization. For overdue push, verify authenticated staff can register/delete only their token, admin token registration is rejected, two concurrent `claim_overdue_notification_deliveries` calls cannot claim the same lease, expired leases can be reclaimed, and a completed occurrence is not enqueued by the worker. Test delivery with Expo credentials on a development device before enabling it in production. Do not claim these have passed until actually executed.
