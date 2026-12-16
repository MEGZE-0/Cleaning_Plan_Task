# Cleaning Plan Manager

A TypeScript monorepo for a cleaning-operations system: native Expo employee app, Fastify REST API, Supabase/PostgreSQL data layer and a Vite administrator dashboard. This repository contains implementation source and reproducible setup instructions; a live Supabase project, physical-device validation, and the two required recordings still need to be supplied by the applicant where marked.

> **Current verification status:** See [`PROJECT_STATUS.md`](PROJECT_STATUS.md) and [`TEST_RESULTS.md`](TEST_RESULTS.md). Do not interpret source code as a successful live Supabase integration.

## Repository map

```text
backend/      Fastify API, auth, rooms/schedules, scans, reports, audit
mobile/       Expo Router native app, camera scanner, persistent offline queue
dashboard/    Vite/React admin console
supabase/     SQL migrations, RLS and seed
scripts/      setup and developer utilities
docs/         architecture and video recording scripts
```

## Architecture

```mermaid
flowchart LR
  M[Expo mobile app] -->|HTTPS + Supabase JWT| API[Fastify API]
  W[React admin dashboard] -->|HTTPS + Supabase JWT| API
  M -->|SecureStore + SQLite queue| Local[(Device storage)]
  API -->|Auth validation / admin Auth| Auth[Supabase Auth]
  API -->|authorized server operations| DB[(PostgreSQL)]
  API -->|private object paths / signed URLs| Storage[Supabase Storage]
  DB -->|RLS for direct user-scoped access| M
  DB -->|Realtime, scoped subscriptions| W
  API -->|optional lease-backed overdue alerts| Push[Expo Push Service] --> M
```

The API uses a server-only Supabase service key for privileged operations and performs explicit role/ownership checks before them. Client applications must only use the public anon key. See [`DECISIONS.md`](DECISIONS.md) for security and audit limitations.

## Requirements

- Node.js 20+ (tested target: Node 22) and npm.
- A Supabase project for real authentication, PostgreSQL, and private Storage.
- Expo Go or a development build for camera and physical-device offline testing.

## Quick start

1. `npm install`
2. Create a Supabase project. Copy `backend/.env.example` to `backend/.env`, `dashboard/.env.example` to `dashboard/.env`, and `mobile/.env.example` to `mobile/.env`; fill values locally. Never commit real keys.
3. Apply `supabase/migrations` using Supabase CLI (`supabase link` then `supabase db push`) or the SQL editor, in filename order. Create/configure the private proof bucket as documented in the migration.
4. Configure Auth email confirmation and password-reset redirect URLs for the dashboard/app. Ensure the API server's public address is reachable from a physical device.
5. Start API: `npm run dev:api`.
6. Start dashboard: `npm run dev:dashboard`.
7. Start native app: `npm run dev:mobile` (scan the Expo QR with a device; use the computer's LAN IP for API URL, not `localhost`).

Optional overdue push alerts require `EXPO_PUBLIC_EAS_PROJECT_ID`, APNs/FCM credentials in the EAS project, a staff opt-in from Profile, and `ENABLE_OVERDUE_NOTIFICATIONS=true` on the API after applying the migration. The worker stays disabled otherwise; see the backend and deployment READMEs.

See `backend/README.md`, `dashboard/README.md`, and `mobile/README.md` for complete env, deployment, and troubleshooting steps. Create development Auth test users with the authorized seed/setup script (never insert profile rows without matching `auth.users`).

## Operational guide

- Create a room and schedule in the dashboard; display or print the generated QR label.
- Sign in as the assigned employee in the mobile app; scan the physical QR through the device camera.
- To demonstrate offline mode, disable connectivity, scan and confirm, restart the app while still offline, then restore connectivity. Confirm sync in the mobile History and dashboard Proof Trail.
- Export room proof as PDF or CSV from the dashboard; verify chain integrity on Audit Integrity.

## Scripts and API

API route/request/error details: [`API_CONTRACT.md`](API_CONTRACT.md). Required migration overview and setup: `supabase/README.md`. Walkthrough and Strength Showcase recording instructions: `docs/WALKTHROUGH_VIDEO_SCRIPT.md` and `docs/STRENGTH_SHOWCASE_SCRIPT.md`. Upload links are intentionally blank until actual recordings exist.

## Quality checks

Run `npm run typecheck`, `npm test`, and `npm run build` after installing dependencies. The root typecheck covers all three workspaces and the Auth-backed seed script; tests include a PGlite PostgreSQL-compatible migration/RLS/RPC harness with minimal Supabase Auth/Storage stubs. This is useful local database coverage, not a substitute for a hosted Supabase project. Actual results are recorded in `TEST_RESULTS.md`. Physical QR/offline testing and live Supabase verification cannot be inferred from a passing local build.

## Submission recordings

- Walkthrough video (MP4, 4–5 min): **Not recorded yet** — upload a genuine recording to Drive/Loom/WeTransfer and replace the placeholder link in your submission copy.
- Strength Showcase video (MP4, 2–3 min): **Not recorded yet** — choose one specialization you can genuinely explain and replace the placeholder link.
