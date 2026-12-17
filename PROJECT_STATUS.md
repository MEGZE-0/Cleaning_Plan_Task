# Project status

- **As of:** 2026-12-16 UTC
- **Branch:** `arena/35d89afa-cleaning-plan-task` (active)
- **Base:** `2c56bdbe38343fe691e4fc4da3449c0109deaa73`

## Summary

The Android ARM64 APK has been built, signature-verified, downloaded over the LAN, installed on an Android 17 phone, and used for real staff sign-in and assigned rooms. The physical airplane-mode scan, restart, and reconnect demonstration is pending. See [Android APK acceptance](TEST_RESULTS.md#android-apk-acceptance).

Hosted Supabase acceptance has since passed for seeded sign-in, role claims, session refresh, recovery token redemption, room and schedule management, scan synchronization, idempotency, private evidence, live reports, audit verification, and Realtime delivery. The dashboard passed a live Edge smoke test. The remaining submission work is the native Android camera and offline demonstration, email delivery verification, and the two videos. Live Expo Push delivery is optional. See [hosted test results](TEST_RESULTS.md#hosted-acceptance).

The local acceptance follow-up fixed the production backend entry point, added loading skeletons for assigned rooms and dashboard views, and added a Supabase access token hook for the application role. All 54 automated tests, workspace typechecks, and web/API builds pass. The production command reaches environment validation. Hosted acceptance still requires configuring a test project, applying both migrations and enabling the hook.

The repository contains the three-app cleaning-management implementation: Expo/React Native staff app, Fastify/TypeScript API, Supabase schema/seed and React/Vite administrator dashboard. The API includes an opt-in Expo Push worker for overdue room occurrences, backed by a durable database lease queue; the staff app exposes explicit notification opt-in from Profile. Local typechecks, PGlite database/RLS/RPC tests, the rest of the automated tests, API/web production builds and both Expo JavaScript exports pass. Hosted Supabase, push-provider delivery, native binaries, physical-device behavior and challenge videos remain unverified. The sandbox has no PostgreSQL/Supabase CLI/Docker or Java/Gradle/Xcode/Android SDK toolchain.

## Local implementation history

| Milestone | Status | Verified evidence / boundary |
|---|---|---|
| Monorepo, TypeScript source, environment templates and docs | TESTED | All workspace typechecks and the root seed utility typecheck pass; npm lock installation succeeds. |
| Fastify API and data services | TESTED (unit/mock boundary) | 42 backend tests pass across 11 files, including PGlite migration/seed/RLS/RPC checks; backend TypeScript build passes. Supabase client routes and Expo provider HTTP still use mocks. |
| Supabase migration, RLS, transaction RPC and seed | TESTED in PGlite / BLOCKED for hosted validation | PGlite executed the 84-statement migration and seed twice; tests cover staff/admin RLS, effective-dated revisions, scan/audit/photo RPCs, rollback atomicity and notification claims. Minimal Auth/Storage objects were stubbed; hosted Supabase was not used. |
| Expo mobile | TESTED (static bundle/config) | Typecheck and 7 logic tests pass; iOS/Android JS exports succeed after adding notification flows. Earlier native prebuild confirmed SQLCipher flags. No native binary/device was built or tested. |
| Dashboard | TESTED | Typecheck, 4 tests, production Vite build, dev server HTTP response. Live Supabase data requires credentials. |
| Full local quality gates | TESTED | `npm run typecheck`, `npm test` (53 total), `npm run build`, and `npm audit --json` (0 findings). |
| Recordings | NOT RECORDED | Both recording scripts exist. No video files or links are claimed. |

## Implemented behavior highlights

- Staff-only public registration, trusted DB role enforcement, session refresh/reset API, staff/admin route boundaries.
- Room CRUD, cryptographically random QR token rotation, effective-dated daily/weekly schedule revisions and assigned-room delivery.
- Real Expo Camera QR scanning, optional checklist/photo, SQLCipher-backed owner-scoped offline queue, reconnect/foreground sync, idempotent batch results and retryable transient failures.
- Private photo Storage with signature/size/type checks, owner verification, content-addressed paths and 60-second signed URLs.
- Real database-derived metrics, staff/schedule/proof/overdue/audit pages, admin exports, business-timezone date filters, dark mode and Realtime scan updates (polling fallback).
- Transactional scan + append-only SHA-256 chain, serial chain writes, verification under a stable head lock, PDF/CSV export.
- Opt-in overdue alerts: staff token enrollment and same-installation account transfer, Expo message batching, invalid-token pruning, exponential retry and database lease claims shared across API replicas. Worker is disabled until configured.

## Pre-hosted acceptance checklist

1. Apply `supabase/migrations/202612160001_initial_schema.sql` to a disposable Supabase project and exercise RLS, Auth triggers, scan idempotency/concurrency, private Storage, audit tamper detection, Realtime and notification-claim leases.
2. Configure secrets locally using the `.env.example` templates, run the Auth-backed seed script against a **non-production** project, and complete dashboard/API integration testing.
3. For overdue alerts, link the mobile app to EAS, configure APNs/FCM and `EXPO_PUBLIC_EAS_PROJECT_ID`, test staff opt-in and an actual delivery, then enable the backend worker only after the migration is applied.
4. Compile/install an iOS/Android development build on a physical device; test camera, permissions, encrypted queue restart, airplane-mode capture, owner switch, reconnect sync and photo progress.
5. Record and upload a genuine 4–5 minute walkthrough and one genuine 2–3 minute Strength Showcase; replace the explicit placeholders only after recording.

No Supabase project/credentials, APNs/FCM push credentials, physical device, or video recording was available in this session. The notification worker's HTTP/database paths have unit coverage but no provider delivery has been attempted. Never interpret the SQL parser or static Expo JS export as external integration or device verification.
