# Architecture and operational design

## Components

```mermaid
flowchart TD
  subgraph Native[Native Expo app]
    Camera[Expo Camera QR] --> Queue[Owner-scoped offline queue]
    Queue --> Cipher[(SQLCipher SQLite)]
    Secure[Expo SecureStore session/key] --> Cipher
    Queue -->|POST /scans/sync + XHR photo upload| API[Fastify API]
    AuthM[Auth screens] -->|Supabase access / refresh via API| SAuth[Supabase Auth]
  end
  subgraph Admin[React dashboard]
    UI[Overview / Rooms / Staff / Proof / Reports / Audit] -->|Bearer access token| API
    UI -->|authorized RLS subscription, optional| Realtime[Supabase Realtime]
  end
  API -->|getUser token check| SAuth
  API -->|explicit role/ownership checks, service key| DB[(PostgreSQL + RLS)]
  API -->|private upload + 60s signed URL| Storage[(Private cleaning-proof bucket)]
  API -->|optional lease-backed overdue alert worker| Push[Expo Push Service]
  Push -->|staff device alert| PushDevice[Mobile device]
  DB --> Chain[(audit_chain_state row lock + append-only audit_log)]
```

## Scan write sequence

1. The mobile scanner validates QR structure against the authenticated user's cached assigned rooms. Offline capture records a UUID, original timestamp, token, checklist, optional copied photo URI, owner ID, retry state, and attempt metadata in the SQLCipher queue before showing success.
2. On connectivity/retry, the client submits batches to `POST /scans/sync` under the matching employee token. The client does not remove a row before server confirmation. A queue-owner check and owner ID predicate prevent cross-account synchronization.
3. Fastify verifies the JWT through Supabase Auth, reads `profiles.role`, validates the body, then calls `record_cleaning_scan` with a server-derived owner ID.
4. The SQL RPC checks staff role, QR token, active room, client time bounds, schedule revision, assigned employee and occurrence window. It serializes concurrent scan writes; duplicate UUID + identical payload returns the original record, conflicting UUID reuse rejects, and unique `(schedule_id, occurrence_date)` prevents a second record for one occurrence.
5. Within the same transaction, the RPC inserts the scan, takes the audit-head row lock, appends a canonical SHA-256 event and updates the chain head. A transaction failure rolls the whole operation back.
6. After a scan is accepted, the client uploads an optional validated private photo using a SHA-256 object path. `attach_scan_photo` checks ownership, updates the stable private object reference, and appends a second audit event.

## Recurrence semantics

Daily schedules occur every local date; weekly schedules use ISO weekdays 1–7. Times are interpreted in `BUSINESS_TIMEZONE` (default `Africa/Cairo`). Overnight windows (end before start) attach the after-midnight segment to the prior occurrence date. Schedule edits create a revision with effective dates; edits default to tomorrow to preserve today's occurrence. The database retains historical revisions. Due means an incomplete occurrence whose deadline has not passed (including before the start of its window); overdue means incomplete after today's deadline; missed means incomplete in a prior local date; Done means server-confirmed scan. The database accepts a client timestamp up to five minutes in the future and no older than 30 days; this is an operational bound, not proof of device clock integrity.

## Overdue alert delivery

The staff app explicitly requests notification permission from the Profile screen, fetches an Expo project-scoped push token, stores it in SecureStore with a per-installation UUID, and registers it through the authenticated API. A token can be reassigned to a different account only by the same installation UUID; sign-out attempts an owner-scoped deletion. Notification taps route back to assigned rooms.

When `ENABLE_OVERDUE_NOTIFICATIONS=true`, the API worker checks the current and previous business-local dates so an overnight window or a short outage is handled. `claim_overdue_notification_deliveries` atomically inserts idempotent schedule/date/staff keys and leases rows with `FOR UPDATE SKIP LOCKED`. API replicas share this claim queue. Expo `DeviceNotRegistered` tokens are removed and transient failures retry with bounded exponential backoff. This is at-least-once around the external provider boundary: a process crash after Expo accepts a message but before the delivery row is marked sent can cause a later retry. The worker is disabled by default and requires the migration, EAS project ID, native APNs/FCM credentials, and an opt-in device.

## Trust model and limitations

- Supabase Auth validates JWTs. API role checks read the protected `profiles` table; user metadata is not an authorization source.
- Client apps receive only public Supabase URL/anon key. API/seed service-role key is secret.
- RLS denies privileged direct writes and scopes direct reads. API service-role operations bypass RLS, so route/SQL authorization checks remain mandatory.
- QR tokens are random 256-bit values. They are shared only to authorized admin views and staff assignments for offline validation; a token is a room identifier, not a substitute for server authorization.
- Local offline queue and photos are app-private; SQLCipher key and Supabase session live in SecureStore. A native development build is required to validate SQLCipher. Device compromise can still expose unlocked data.
- Hash chain detects changed event contents, sequence issues and internal link breaks. It cannot protect itself against a sufficiently privileged database administrator who rewrites both records and chain head; independent external checkpoints are required to detect full tail truncation.
- This checkout has no Supabase credentials or physical device. See `TEST_RESULTS.md` for the boundary between tested code and live integration.
