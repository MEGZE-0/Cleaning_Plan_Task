# Fastify API contract

Base URL defaults to `http://localhost:3000`. JSON is UTF-8. Protected routes require `Authorization: Bearer <Supabase access token>`. The API verifies the token with Supabase Auth, reads the trusted `profiles.role`, and derives scan ownership from that profile; clients must never send a user ID to assign scan ownership. `BUSINESS_TIMEZONE` defaults to `Africa/Cairo`.

Errors use `{ "statusCode": number, "error": string, "message": string }`. Validation errors are 400; absent/invalid sessions 401; authenticated but forbidden 403; missing objects 404; conflicts 409; rate limiting 429; temporary backend/database failures 5xx. `POST /scans/sync` is the exception to normal request-level errors: after request validation, each item independently returns `synced`, `duplicate`, `rejected`, or `retry`.

## Authentication

- `POST /auth/register` — public; `{name,email,password}`; creates a staff account only. Passwords require 12–128 characters. Email confirmation may be required by the Supabase project.
- `POST /auth/login` — public; `{email,password}`; returns `{access_token,refresh_token,expires_at,user}`.
- `POST /auth/refresh` — public; `{refresh_token}`; rotates/revalidates the Supabase session and returns a new session/profile.
- `POST /auth/forgot-password` — public; `{email}`; generic response prevents account enumeration. Reset redirect comes only from operator configuration (`PASSWORD_RESET_REDIRECT_URL`), never from request input.
- `POST /auth/complete-password-reset` — public; `{access_token,refresh_token,password}`; validates recovery tokens through Supabase Auth and updates the password.
- `GET /auth/me` — protected; current database-backed profile.

## Rooms and schedules

- `GET /rooms/my` — authenticated; today's active assigned room occurrences and QR tokens for the signed-in employee. Business-local schedule windows are returned.
- `GET /rooms` — admin; paginated rooms and schedules, including QR tokens for authorized management.
- `POST /rooms` — admin; `{name,floor}`; returns room with generated random QR token.
- `PATCH /rooms/:id` — admin; partial `{name,floor,is_active,regenerate_qr}`.
- `POST /rooms/:id/schedules` — admin; `{assigned_to,frequency,window_start,window_end,days_of_week?}`. Daily schedules cover all days; weekly schedules require unique ISO weekdays 1–7. The API preflights overlapping windows for the same staff member/room, including overnight spill; scan ingestion fails closed if a concurrent schedule change makes an occurrence ambiguous.
- `PATCH /schedules/:id` — admin; partial schedule fields including `is_active` and optional effective date. Schedule changes default to the next business-local day and preserve revisions.
- `GET /rooms/:id/schedules` — admin; room schedule list.
- `GET /staff` — admin; paginated employee directory/workload.

## Scans and evidence

- `POST /scans` — authenticated staff; JSON `{scan_id,qr_token,scanned_at,checklist?}`.
- `POST /scans/sync` — authenticated staff; `{scans:[{scan_id,qr_token,scanned_at,checklist?}]}` (1–50 records). Item outcomes are independent. Temporary failures return `retry`; clients must retain them. Scan IDs are idempotent only when the owner and payload match.
- `POST /scans/:id/photo` — authenticated staff owner; multipart field `photo`; only signature-validated JPEG/PNG/WEBP, capped by `MAX_UPLOAD_BYTES`. The first accepted photo is immutable; same-content retries are idempotent. Returns a private stable object path.
- `GET /scans/:id/photo-url` — record owner or admin; returns a 60-second signed URL.
- `GET /scans/:id/audit` — admin; related audit-chain events.
- `GET /scans/my?page=1&limit=20&from=&to=` — authenticated; own paginated history.
- `GET /scans` — admin; optional `room_id`, `employee_id`, `from`, `to`, `page`, `limit`.

For scan list `from`/`to`, ISO timestamps represent exact instants; date-only `YYYY-MM-DD` values include the whole business-local calendar date, with an exclusive next-midnight upper bound. The backend rejects invalid or inverted date ranges.

## Reports, audit, runtime

- `GET /reports/overdue` — admin; optional date range, `room_id`, `employee_id`, `floor`, `status` (`due`, `done`, `overdue`, `missed`). Default is the last seven business-local dates and returns overdue/missed by default.
- `GET /reports/proof?room_id=<uuid>&from=<date>&to=<date>&format=pdf|csv` — admin; business-local date range (maximum 366 days); downloadable PDF/CSV.
- `GET /audit` — admin; paginated events.
- `GET /audit/verify` — admin; chain validity/count/first mismatch, including head comparison. Verification serializes against concurrent appends.
- `GET /dashboard/stats` — admin; schedule-derived KPIs/activity/floors/recent scans.
- `GET /settings` — admin; timezone, upload, private bucket and audit configuration.
- `GET /health` — public liveness only; does not disclose secrets or assert Supabase readiness.

## Overdue push notifications (optional background worker)

- `POST /notifications/push-token` — authenticated staff; `{expo_push_token,device_id?}`; validates Expo token shape, rate-limits registration, and binds the token to the server-derived staff profile. An existing token can move between accounts only when the same installation UUID is supplied.
- `DELETE /notifications/push-token` — authenticated; `{expo_push_token}`; removes only the current account's token.

The API process can run the optional Expo Push worker when `ENABLE_OVERDUE_NOTIFICATIONS=true`. It checks the current and previous business-local date (to cover overnight windows), enqueues each overdue schedule occurrence once, and claims deliveries with a database lease so multiple API instances do not normally send the same occurrence concurrently. Transient provider failures back off and retry; `DeviceNotRegistered` tokens are pruned. An external push acceptance followed by a process crash before the database update can still cause a duplicate after the lease expires (delivery is not exactly-once).

Enable with `OVERDUE_NOTIFICATION_INTERVAL_MS` (30 seconds–1 hour; default 60 seconds) after applying the migration. The mobile app additionally needs a linked EAS `EXPO_PUBLIC_EAS_PROJECT_ID`, native APNs/FCM credentials, notification permission, and an explicit opt-in from Profile. `EXPO_PUSH_ACCESS_TOKEN` is optional and is backend-only. Without these settings, notifications are not dispatched.

## Pagination, recurrence and integrity

Pagination is one-based; `limit` is capped at 100. Frequencies are `daily` and `weekly`; `window_start` / `window_end` are `HH:mm`, and an end earlier than start represents an overnight window. Day-of-week values are ISO weekdays. Scans must match one active assigned schedule revision and its time window. Client timestamps are bounded (no more than five minutes in the future or 30 days old) but are still untrusted device claims.

PostgreSQL function `record_cleaning_scan` validates QR, profile role, room, time, schedule revision and idempotency, then writes the scan plus SHA-256 audit event in one transaction. A singleton lock serializes chain writes. The hash chain is tamper-evident, not tamper-proof against a sufficiently privileged database operator without an independent checkpoint.
