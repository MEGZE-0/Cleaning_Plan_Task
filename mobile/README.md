# Cleaning Plan Manager mobile

Native Expo Router and React Native client for cleaning staff. This is not a responsive web substitute: QR capture uses `expo-camera` and offline state is stored in encrypted SQLite (SQLCipher) with its key in Expo SecureStore.

## Setup

1. Install the repository workspace: `npm install` from the root.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, and the public anon key. To enable overdue alerts, link the app to an Expo EAS project and set its public `EXPO_PUBLIC_EAS_PROJECT_ID`; configure APNs/FCM push credentials for the native builds. On a physical device, use the computer's LAN IP (for example `http://192.168.1.20:3000`), not `localhost`; use a reachable HTTPS API for production.
3. Run `npm run start --workspace=mobile`.
4. Build a native development client (`npx expo prebuild`, then `npx expo run:android` or `npx expo run:ios`) to test SQLCipher and camera. Expo Go does not include the SQLCipher native module configured here.

## Features

- API-backed Supabase Auth login, staff-only registration, recovery link/deep-link reset completion, session refresh and expiry handling.
- Exactly four primary tabs: Rooms, Scan, History, Profile.
- Assigned room cache, search/floor/status filters, camera QR scanner, optional checklist and evidence photo.
- Client UUID and original time are saved before network sync; owner-scoped encrypted queue survives restart, batches sync idempotently, and pending photo upload retries after scan confirmation.
- Queue rows are retained on transient errors or permanent rejection. A different user cannot submit another employee's queued rows.
- Opt-in Expo overdue push alerts from Profile; tapping an alert opens assigned rooms, and logout best-effort unregisters the current installation.

## Reset link

In Supabase Auth, enable the app deep link (for example `cleaningplan:///reset-password`) in allowed redirect URLs and configure the recovery email redirect to `PASSWORD_RESET_REDIRECT_URL`. Confirm the exact deep-link route on both iOS and Android in a development build.

## Physical device networking

Bind the API to `0.0.0.0`; allow the device to reach the development computer's LAN address through the firewall. Do not use the browser preview URL from a native device unless it is publicly reachable and CORS is configured. The anon key is public; never put the service-role key in Expo config.

For an Android APK that can start in airplane mode, generate Android sources with `npx expo prebuild --platform android`, then run `gradlew.bat :app:assembleRelease` from `mobile/android` on Windows with the Android SDK and JDK available. The APK is written to `app/build/outputs/apk/release/app-release.apk` and includes the JavaScript bundle. The generated project uses the Expo template's test signing key. Use a private signing key and HTTPS for distribution.

For LAN testing, set `EXPO_PUBLIC_API_URL` before prebuilding and keep the phone on the same network as the API host. The Android config permits HTTP only for the configured private IPv4 address. Rebuild the APK if that address changes.

On Windows, use a short workspace path and a short `GRADLE_USER_HOME` such as `C:\Gradle` to keep native dependency paths within Ninja's file path limit.

For Android push, set `FIREBASE_ANDROID_CONFIG` to the local path of the Firebase Android app's `google-services.json` before prebuilding. The Firebase package must match `com.cleaningplan.manager`. Upload a separate FCM v1 service-account credential to Expo. Only the Android client configuration is used by the APK.

## Verification

Run `npm run typecheck --workspace=mobile` and `npm run test --workspace=mobile`. Camera, SQLCipher, offline restart, and real Auth require a physical/emulated device and a configured Supabase project; see root `TEST_RESULTS.md` for actual results.
