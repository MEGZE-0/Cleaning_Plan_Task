# Test and verification results

Updated 2026-12-16 UTC. Only executed results are recorded below. Static/test success is not a live Supabase or device acceptance claim.

## Local checks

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
