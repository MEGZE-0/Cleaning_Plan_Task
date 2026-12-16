# Architecture decisions

## Current decisions

1. **npm workspaces with Expo-compatible peer singletons.** The mobile, backend and dashboard are separately deployable; root shared React/React Native development pins prevent Expo modules hoisting incompatible native peers.
2. **Supabase Auth is the identity provider; Fastify is the application authorization boundary.** The mobile app uses API-mediated Supabase Auth, while the dashboard signs in with Supabase Auth's public anon client. Both send bearer tokens to Fastify, which validates with `auth.getUser` and reads authoritative `profiles.role`; user-editable metadata is never an authorization source.
3. **RLS remains defense in depth.** Direct client reads use `auth.uid()` and trusted database roles. Direct client writes to protected records are revoked. The service-role key is backend/seed-only; API paths explicitly authorize before privileged operations.
4. **Atomic scan + audit creation.** A `SECURITY DEFINER` PostgreSQL function validates staff, room QR, occurrence and timestamp, serializes with a chain-head row lock, then inserts the UUID-keyed scan and deterministic SHA-256 event in one transaction. Matching owner/payload retries return the original record; conflicting ID reuse is rejected.
5. **Occurrence semantics.** Daily/weekly schedules are evaluated in an IANA business timezone (default `Africa/Cairo`); revisions retain old recurrence. A scan must match exactly one assigned schedule window. Device timestamps are preserved as claims, bounded against unreasonable future/old times, and never treated as trusted server time.
6. **Offline queue.** Scan UUID/time/token/checklist/photo path are persisted in SQLCipher SQLite using a random SecureStore-held key. Rows are owner-scoped, retained until confirmation (or visible permanent rejection), automatically retried when foreground/connectivity returns, and never sent under another user's session.
7. **Evidence path.** Fastify checks MIME and binary signature, size, owner and stable content-addressed key; Supabase bucket remains private. The first attached photo is immutable, and authorized viewers receive short-lived signed URLs.
8. **Audit-chain limitations.** Hash chaining detects changed event fields, broken links/sequence, and a stored-head mismatch. It cannot withstand privileged rewriting of both records and head; independent checkpoints are needed for robust tail-truncation detection. Verification locks the head against concurrent appends.
9. **Exports and metrics.** Authorized backend queries produce PDF/CSV; formula-prefixed CSV cells are neutralized. Dashboard stats and report date filters are derived in business timezone, not canned values. Dashboard Realtime scan updates are enabled by migration with polling fallback.
10. **Overdue notifications are opt-in.** The API worker is disabled by default; when enabled, a lease-backed Postgres queue deduplicates occurrences across API replicas and Expo Push handles provider delivery. Staff permission/token registration is explicit. A crash between provider acceptance and DB acknowledgement can duplicate an alert, so the contract is at-least-once around that boundary.
11. **No fake integration claims.** Blank environment templates and setup instructions are provided. SQL parsing/static exports do not establish live Supabase, native-device or notification delivery behavior.

## Revisit if needed

- Database schedule-overlap preflight is performed by the API; the scan RPC fails closed if a concurrent schedule edit creates an ambiguous occurrence. If stronger schedule-write serialization is required, move the preflight into a DB transaction/RPC.
- Expo APNs/FCM credentials, Supabase credentials, the migration, and a native device are deployment prerequisites; no push delivery has been proven in this sandbox.
- Supabase Auth JWT signing modes are delegated to `auth.getUser(accessToken)` instead of a hard-coded JWT secret.
