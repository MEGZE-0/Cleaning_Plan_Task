# Administrator dashboard

React 19 + Vite + TypeScript + Tailwind 4 operations console. It authenticates directly with Supabase Auth using the public anon key and sends the resulting access token to Fastify. The API enforces the authoritative administrator profile role; staff sessions are signed out and rejected. No service-role key is included here.

## Setup

```bash
cp .env.example .env
# Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (public values)
# Leave VITE_API_URL=/api for local Vite proxy, or set the deployed API URL
npm run dev --workspace=dashboard
```

Vite binds to `0.0.0.0:5173`; `/api` is proxied server-side to `http://127.0.0.1:3000` for local development, so browser requests do not call browser-localhost. Production requires a reverse proxy or `VITE_API_URL` pointing at a reachable HTTPS API and an allow-listed backend origin.

## Pages

- Overview: real schedule-derived KPI data, seven-day activity chart, floor progress and latest confirmed scans.
- Rooms & Schedules: create/edit/deactivate rooms, create/edit/deactivate daily or weekly schedules, assign staff, show/download/print QR labels, regenerate with confirmation.
- Staff: directory and current workload.
- Proof Trail: room/staff/date filters, pagination, checklist/photo view, related chain events, PDF/CSV download.
- Overdue Cleanings: due/current overdue/historical missed schedule occurrences and filters.
- Audit Integrity: explicit database chain verification, verified event count, first inconsistency and recent events.
- Settings: backend timezone/upload/private storage/audit configuration and persistent theme toggle.

All user-facing destinations are real routes. Data pages surface loading, error, retry, empty, and permission-aware states. Metrics do not fall back to canned demo data. The `staff_on_duty` KPI means a distinct staff member with at least one active schedule occurrence for the business-local day; it is a schedule-based proxy, not an attendance check-in feature.

## Quality checks

```bash
npm run typecheck --workspace=dashboard
npm test --workspace=dashboard
npm run build --workspace=dashboard
```

The QR print action opens a printable room card; test pop-up permissions in the target browser. PDF/CSV comes from API routes, not a client-side mock.
