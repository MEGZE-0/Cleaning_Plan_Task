# Test and verification results

## Physical photo and secure viewer

- On an Android phone, the staff account submitted a scan with an attached camera photo during an assigned window. The batch scan and photo upload returned HTTP 200, and the 200,220-byte JPEG was retrieved from the private Supabase bucket.
- In Edge, the secure proof action opened the signed Storage URL in a separate tab with no opener and rendered the modal preview. The screenshot's earlier record used a one-pixel test PNG.
- A separate phone scan outside its assigned window was rejected before photo upload. The confirmation flow now reports an immediate rejection or pending photo upload explicitly.

Updated 2026-12-16 UTC. Only executed results are recorded below. Static/test success is not a live Supabase or device acceptance claim.

## Android APK acceptance

- Built the ARM64 Android release APK with bundled JavaScript and test signing. APK Signature Scheme v2 verification passed, and the package contains the LAN API address and native SQLCipher.
- Downloaded the APK over the LAN and verified that its SHA-256 matches the local file. Installed and cold-launched the APK on an Android 17 phone using ADB.
- The first device run exposed a double read of successful API response bodies. Fixed the mobile API client, added a regression test, rebuilt and reinstalled, and verified real staff sign-in and the native QR scanner screen on the phone.
- All workspace typechecks and 56 automated tests passed after the mobile API fix.

## Hosted acceptance

Tested against the dedicated Cleaning Plan Supabase project with both migrations and the access token hook enabled. The seed created 10 rooms, 10 schedules, 68 confirmed scans across seven days, two intentional missed occurrences, and working admin and staff accounts.

- Hosted Auth passed admin and staff sign-in, role claims, token refresh, role enforcement, and direct data access policies. Recovery link redemption and sign-in after the QA password change passed. Delivery of the reset email to an inbox was outside this test.
- A live staff assignment and QR token rotation passed. Scan sync, duplicate replay, staff history, private photo upload and signed download, proof queries, PDF/CSV exports, and audit verification passed. An authenticated administrator received a newly inserted scan over Supabase Realtime.
- In Edge, staff were denied dashboard access and administrators could sign in, view KPIs, download both report formats, and verify the audit chain.
- The repository checks passed with 55 tests, all typechecks, and the production backend/dashboard builds. The Android and iOS JavaScript exports were verified in the preceding local run.
- Android camera, encrypted queue persistence in airplane mode, and reconnection on a physical phone remain pending. Hosted SMTP delivery and optional Expo push delivery remain pending. The required two submission recordings are still open.

## Earlier local acceptance follow-up

- `npm test` passed 54 tests. The new PGlite test confirms that the token hook issues the current profile role, preserves the built-in database role, and rejects direct authenticated calls.
- `npm run typecheck`, `npm run build`, and both Expo JavaScript exports passed.
- The compiled API returned HTTP 200 for `/health` and HTTP 401 for unauthenticated `/auth/me` in a loopback smoke test. `npm start --workspace=backend` resolved the production entry point and reached environment validation.
- The local dashboard and Metro servers responded. Hosted sign-in, role claim issuance, and the Android camera/offline workflow remain pending.

## Earlier local checks

| Command / check | Result | Notes |
|---|---|---|
| `npm install` / `npm install --workspace=@cleaning-plan/mobile` | PASS | Lockfile resolves Expo SDK 58 packages and singleton React 19.3.0 / React Native 0.88.2 plus matching Expo-compatible native peers. `npm ls react react-dom react-native react-native-gesture-handler react-native-reanimated react-native-worklets --all` exits 0; every transitive dependency dedupes to the intended versions. |
| `npm run typecheck` | PASS | Backend, dashboard and mobile TypeScript plus the root Auth-backed seed utility (`tsconfig.seed.json`) pass. |
| `npm test` | PASS — 53 tests | Backend 42 (11 files), dashboard 4 (2 files), mobile 7 (2 files). Includes six PGlite migration/seed/RLS/RPC integration tests. |
| `npm run build` | PASS | Backend TypeScript production build and dashboard Vite production build succeed; no chunk-size warning in final build. This command does not compile native binaries. |
| `npm audit --json` | PASS — 0 vulnerabilities | Final audit output reports 0 info/low/moderate/high/critical findings. Root `minimatch` override is `^11.0.13`. |
| `npm exec --workspace=@cleaning-plan/mobile -- expo config --type public` | PASS | Config resolves to Expo SDK 58.0.0; camera, SQLCipher, SecureStore and image-picker plugins resolve. |
| `expo prebuild --platform android --no-install --clean` | PASS | Generated Android project; `android/gradle.properties` contained `expo.sqlite.useSQLCipher=true`. No Gradle/Android binary build was run. Generated project directory was removed afterward. |
| `expo prebuild --platform ios --no-install --clean` | PASS | Generated iOS project; `ios/Podfile.properties.json` contained `expo.sqlite.useSQLCipher=true`. No CocoaPods/Xcode binary build was run. Generated project directory was removed afterward. |
| `expo export --platform ios --output-dir dist/ios --clear` | PASS | Metro bundled 1,967 modules; static iOS JS bundle exported (~5.3 MB), including opt-in notifications UI/handlers. |
| `expo export --platform android --output-dir dist/android --clear` | PASS | Metro bundled 1,964 modules; static Android JS bundle exported (~5.3 MB), including opt-in notifications UI/handlers. |
| PGlite migration/RPC/RLS integration tests | PASS — embedded Postgres compatibility harness | Executes the full migration and development SQL seed with stubbed Supabase Auth/Storage objects; tests seed repeatability, staff/admin RLS, effective-dated schedule revisions, scan idempotency/rollback, audit/photo RPCs, and notification leases. This is not a hosted Supabase integration. |
| PostgreSQL parser (`pglast`) on migration and seed | PASS — syntax parse only | Parser accepted 84 top-level migration statements and 2 seed statements; the claim RPC body passed PL/pgSQL grammar parsing. Runtime behavior is separately covered by PGlite, not pglast. |
| Dashboard dev server + HTTP request with preview Host header | PASS | Vite listened on `0.0.0.0:5173`, accepted preview-style host and returned the application HTML. Supabase login remains unconfigured in this preview. |

## Automated test coverage

- Backend: PGlite executes the migration/seed and tests staff/admin RLS, room ownership, QR-token secrecy, effective-dated revisions, scan idempotency/rollback, append-only audit/photo RPCs, notification claim leases and scan suppression. Other tests cover mocked API validation/role boundaries, partial scan sync and transient retries, recurrence, Expo Push batching/errors, business-local dates, audit hashing, CSV safety and PDF generation.
- Dashboard: trusted-role authorization, format/date helpers including Cairo-local date boundaries.
- Mobile: QR token parsing, combined room filtering, owner isolation and bounded sync retry, EAS project-ID fallback, push-token shape and notification payload handling.

PGlite exercises the actual PostgreSQL migration and selected RPC/RLS logic with local Auth/Storage stubs, but does **not** prove behavior on the hosted Supabase database, real Supabase Auth/Storage/Realtime, concurrent DB connections, Expo native camera/SQLCipher, or a physical-device flow.

## External checks not run / blocked

- Supabase migration was executed in PGlite with minimal Auth/Storage schema stubs, but was **not applied to a hosted Supabase project**; no project URL/keys or Supabase CLI was available.
- Auth-backed `npm run seed`, hosted RLS checks, concurrent SQL transactions/notification claims, private Storage access, signed URL expiry, and Realtime channel update were **not run**. PGlite tests cover selected single-connection RLS and RPC paths only.
- No EAS project ID or APNs/FCM credentials were supplied. The optional worker is disabled by default; Expo provider delivery, notification permission, token enrollment on a physical device, and alert tap behavior were **not** exercised end-to-end.
- Android/iOS native binaries were **not built**. Static JS export and `prebuild --no-install` are configuration/bundle checks, not device builds. Java, Gradle, Xcode, and Android SDK environment variables/tools were absent in the sandbox.
- Physical camera QR scan, airplane-mode persistence/restart, owner switching, reconnect sync and photo upload progress were **not run**; no physical device/emulator was supplied.
- `expo install --check` previously failed because its compatibility-data network request disconnected. The workspace peer versions were subsequently aligned to local `bundledNativeModules.json`, prebuild succeeded, and both platform JS exports passed; the network-dependent command was not rerun.
- Walkthrough and Strength Showcase **videos do not exist**. Only honest recording scripts are provided; no URLs are claimed.
