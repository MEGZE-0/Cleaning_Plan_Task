# Strength Showcase — choose exactly one specialization

**Requirement:** Separate 2–3 minute English MP4 voice-over with a live screen capture. No slides. The final submission must choose exactly one specialization and show actual running code. These are four alternative plans; do not combine them into one submitted video. Choose only an area the applicant can genuinely explain.

## Option A — Mobile Application (2:30)

**0:00–0:10:** Say: “My specialization for this showcase is Mobile Application.” Show the real app, not a slide.

**0:10–0:55:** Show assigned Rooms and a real QR scan flow. Explain camera permission, duplicate-event guard, local assigned-room token cache, and why cleaning cannot be confirmed by a manual button.

**0:55–1:40:** Enable airplane mode, scan the QR, complete the optional checklist, save, restart, and show Pending Sync. Briefly show `mobile/storage/database.ts` and `mobile/services/scans.ts`: SQLCipher, SecureStore-held key, client UUID, original timestamp and queue owner.

**1:40–2:15:** Restore connectivity and show sync/photo progress. Explain the owner predicate, batch partial outcomes, bounded backoff and server-confirmation-before-delete rule.

**2:15–2:30:** State the tradeoff: SQLCipher requires a native development build, and offline device time remains user-controlled evidence rather than trusted time.

## Option B — Backend (2:30)

**0:00–0:10:** Say: “My specialization for this showcase is Backend.” Show the Fastify route/test or running API.

**0:10–0:50:** Show `POST /scans/sync` route and its Zod schema/partial item responses. Explain why one invalid item does not discard successful items.

**0:50–1:35:** Show `record_cleaning_scan` in the SQL migration. Trace token validation, schedule/employee/time matching, client UUID idempotency, unique schedule-occurrence constraint and second duplicate lookup under the chain-head lock.

**1:35–2:10:** Show audit event hashing and `verify_audit_chain`. Explain transaction atomicity and why privileged DB edits/tail truncation need an independent checkpoint.

**2:10–2:30:** Show the automated Fastify tests and report honestly which require configured Supabase/Postgres to run.

## Option C — Dashboard (2:30)

**0:00–0:10:** Say: “My specialization for this showcase is Dashboard.” Show the live admin console.

**0:10–0:50:** Show Rooms & Schedules: create/edit a room, display/download/print QR, assign a recurring window and explain effective-dated schedule revisions.

**0:50–1:35:** Show Proof Trail filters and open a confirmed scan; show original versus synchronization timestamps, optional photo via short-lived signed URL and linked audit events.

**1:35–2:10:** Export real PDF/CSV and run audit verification. Show the API request/response integration or page source.

**2:10–2:30:** Explain how loading/error/empty states and server-backed metrics avoid hardcoded demonstration values.

## Option D — Frontend (2:30)

**0:00–0:10:** Say: “My specialization for this showcase is Frontend.” Show the running responsive dashboard/mobile interface.

**0:10–0:55:** Show responsive layout, reusable Tailwind/React elements or mobile design tokens, and light/dark preference. Explain how the shared patterns keep status, spacing and actions consistent.

**0:55–1:35:** Demonstrate a validated accessible form, visible field errors, destructive-action confirmation, loading, error retry and empty states using actual server data.

**1:35–2:10:** Show a mobile room list with combined search/floor/status filters and screen-reader/keyboard-friendly controls.

**2:10–2:30:** Show the related source and explain one UI decision tied to efficient staff task completion.

## Final recording checklist

- Choose exactly one option (A, B, C, or D); do not submit this document or multiple specializations as the video.
- Use the actual app and source; no slides, mock interface, or invented claims.
- Keep to 2–3 minutes and narrate in English.
- Do not claim personal implementation/understanding the applicant cannot substantiate.
- Upload a genuine MP4 separately from the 4–5 minute walkthrough. README link: **Not recorded / not uploaded yet — add the chosen video URL here.**
