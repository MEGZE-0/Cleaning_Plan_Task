# Test and verification results

## Local checks

- `npm run typecheck` and `npm run build` passed. The build covers the Fastify API and Vite dashboard.
- `npm test` passed 56 tests across the backend (44), dashboard (4), and mobile app (8). The local database tests cover migrations, seed data, row-level security, scan idempotency, and audit and photo operations.

## Hosted acceptance

- Applied both migrations, enabled the access token hook, and seeded a hosted Supabase project with admin and staff accounts, 10 rooms, 10 schedules, 68 confirmed scans, and two intentionally missed cleanings.
- Verified staff and admin sign-in, role claims and access restrictions, session refresh, recovery token redemption, room and schedule management, QR rotation, scan sync and duplicate handling, private photo storage and signed downloads, PDF/CSV exports, audit verification, and a live Realtime scan event.
- In Edge, staff were denied access to the admin dashboard. An administrator viewed live KPIs, downloaded both report formats, verified the audit chain, and opened a signed proof photo in a separate tab.

## Android APK and phone test

- Built and signature-verified the ARM64 APK with bundled JavaScript and SQLCipher. Verified the LAN download checksum and installed and launched the APK on an Android 17 phone.
- Verified staff sign-in, assigned rooms, and the QR scanner on the phone. A staff scan submitted during an assigned window uploaded a 200,220-byte JPEG. The image was retrieved from private Supabase Storage and opened from the dashboard at 1440 × 1920 pixels.

## Still unverified

- Password-reset email delivery to an inbox.
- Optional Expo Push delivery to a device. The Android Firebase configuration was included in a rebuilt APK, and FCM accepted a validation-only request.
- A complete physical airplane-mode scan, app restart with the scan still queued, and automatic sync after reconnecting.
