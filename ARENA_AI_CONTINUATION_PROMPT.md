# Continuation prompt — Cleaning Plan Manager

You are continuing on the same Arena branch `arena/35d89afa-cleaning-plan-task` (active; branched from `2c56bdbe38343fe691e4fc4da3449c0109deaa73`). The user requests a functional, secure, documented full-stack cleaning-management system: Expo/React Native/TypeScript mobile app with Expo Router, Camera, SecureStore and persistent offline storage; Fastify/TypeScript/Zod API; Supabase Auth/PostgreSQL/Storage/RLS; React/Vite/TypeScript/Tailwind admin dashboard.

## Current status

Read `PROJECT_STATUS.md`, `PROJECT_REQUIREMENTS.md`, `IMPLEMENTATION_PLAN.md`, `API_CONTRACT.md`, `DECISIONS.md`, `TEST_RESULTS.md`, and `HANDOFF.md` before making further changes. The full source for all three apps and the SQL migration/seed/docs exist. Latest verified 2026-12-16: `npm run typecheck` passed (three app workspaces plus seed utility); `npm test` passed 53 tests (backend 42, dashboard 4, mobile 7); `npm run build` passed; `npm audit --json` showed 0 vulnerabilities; iOS/Android Expo JS exports pass after notification UX changes. PGlite executes the full migration and SQL seed with Auth/Storage stubs; integration tests cover seed idempotence, selected staff/admin RLS, effective-dated revisions, scan/audit/photo rollback, and overdue claim/reclaim. The 84 migration and 2 seed statements also pass pglast parsing. This is not hosted Supabase or concurrent-connection validation. Optional Expo overdue worker uses durable leases and retries, but is disabled by default and has not been connected to live Supabase/APNs/FCM. Dashboard preview is running at 5173 without Supabase environment values. Exact full-tree `npm ls react react-dom react-native react-native-gesture-handler react-native-reanimated react-native-worklets --all` exits 0. Sandbox lacks PostgreSQL/Supabase CLI/Docker and Java/Gradle/Xcode/Android SDK.

## Mandatory constraints and acceptance criteria

- Continue implementing real source; never replace the required technologies with static UI or fake API responses.
- Staff/admin Auth with trusted database roles; public registration must only create staff. QR token/room/schedule controls and assignment; real camera scanning; optional checklist/private evidence photo.
- Durable owner-isolated offline queue preserves UUID/time/token/checklist/photo until server confirmation; automatic retry/sync never submits one employee's queue under another employee.
- Real dashboard metrics, rooms/schedules/staff/proof/overdue/audit pages, PDF/CSV export, migrations/RLS/seed/docs/tests.
- Scan RPC performs idempotent validation and appends SHA-256 audit event transactionally. State chain limits honestly: privileged database rewrites and tail truncation need an external checkpoint.
- Never commit production secrets or put service-role credentials in client apps. Env templates stay blank. Do not request tokens/passwords in chat.
- Do not claim unrun external integrations, builds, tests or videos. No Supabase project credentials or physical device were supplied. Video scripts exist; actual walkthrough and Strength Showcase videos do not.
- Keep `PROJECT_STATUS.md`, `TEST_RESULTS.md`, `HANDOFF.md`, and this file current at interruption.

## Current implementation details worth preserving

- Root workspaces: `backend`, `dashboard`, `mobile`; root pins the shared React Native/React peers to Expo SDK 58-compatible versions (React 19.3.0, RN 0.88.2, gesture handler ~3.3, Reanimated 4.7.1, worklets 0.13.0). SQLCipher is enabled through Expo plugin and stored-key PRAGMA.
- Dashboard Vite uses `/api` proxy to backend and permits preview host; live Supabase/Realtimes require project config.
- The mobile queue uses SQLCipher SQLite, SecureStore key/session, owner-specific pending rows, foreground/reconnect batch sync and photo progress. Staff can explicitly enable Expo overdue alerts in Profile; EAS project ID/APNs/FCM credentials are needed for delivery.
- The optional API worker evaluates current/prior business-local overdue occurrences, claims deduplicated rows via a service-only `FOR UPDATE SKIP LOCKED` lease RPC, batches Expo calls, prunes unregistered tokens and backs off transient failures. It must remain disabled until the migration and provider are configured; external acceptance can still duplicate after a worker crash before DB acknowledgement.
- API date-only scan filters are inclusive in backend business timezone; timestamps remain exact instants.
- Backend route tests mock Supabase. SQL parser acceptance is not DB validation.
- Exact result counts, platform exports and manual blockers are in `TEST_RESULTS.md`.

## Remaining manual acceptance

Apply migration on disposable Supabase, test Auth triggers/RLS/transaction concurrency/private Storage/signed URLs/Realtime and two-worker notification lease claiming, run Auth-backed seed, link EAS and configure APNs/FCM, build/install native app on a device, test push opt-in/delivery/tap plus QR/offline/restart/owner-switch/reconnect/photo flow, then produce genuine recordings. Never fabricate environment values or video links.
