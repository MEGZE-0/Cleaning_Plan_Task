# Cleaning Plan Manager — walkthrough video script

**Recording target:** 4–5 minutes, English narration, MP4 screen recording. Record the genuine running application on a physical phone and browser. Do not record a fake QR, fabricated sync, or unconfigured dashboard. Replace this script's placeholders with the actual environment details only when recording.

## Before recording (not part of narration)

1. Provision a development Supabase project, apply migrations and `npm run seed`; log in as the seeded administrator and staff user.
2. Start backend and dashboard. Build/install the Expo app on a physical device. Confirm that the phone can reach the backend via the host computer's LAN IP.
3. Print/display a real room QR from dashboard → Rooms & Schedules. Keep the phone signed into the assigned staff account and load Today's Rooms once so the encrypted offline cache is populated.
4. Put the phone and desktop in the capture layout. Enable microphone and verify no credentials, emails, tokens, QR secrets, or private customer data are visible.

## Narration and screen plan (approx. 4:30)

### 0:00–0:25 — Introduction
**Show:** Dashboard overview, then the mobile Rooms tab.

**Narrate:** “This is Cleaning Plan Manager, a native cleaning-operations workflow with an Expo employee app, a Fastify API, and a Supabase-backed administrator dashboard. The overview is computed from schedule occurrences and server-confirmed scans; staff completion is never a manual room toggle.”

### 0:25–0:55 — Assigned mobile work
**Show:** Employee identity/profile, Today's Rooms, date, floor/status filters and schedule window. Briefly open History to show confirmed versus local states, then return to Scan.

**Narrate:** “The employee sees only assigned rooms, today's time windows, and Due, Done, or Overdue status. Room assignments can be searched and filtered. When offline, the app uses only its securely cached assigned room data.”

### 0:55–1:35 — Real QR scan and airplane mode
**Show:** A printed physical room QR label. Enable airplane mode visibly in the device system controls, return to the app, scan the real printed QR using the device camera, optionally tick one or two checklist items, and save the cleaning.

**Narrate:** “I am enabling airplane mode now. I scan the physical QR label through Expo Camera. The checklist and photo are optional. Saving first writes the scan UUID, original timestamp, QR token, checklist, employee owner and optional local photo into encrypted SQLite; the app can finish recording without network access.”

### 1:35–2:00 — Offline persistence
**Show:** History with Pending Sync, then fully close/reopen the app while still in airplane mode and show the pending record remains. Do not delete/recreate the queued record.

**Narrate:** “The scan is clearly marked Pending Sync, not server verified. I have restarted the app while offline and the same queue item is still present. It is bound to this employee, so a different account cannot upload it.”

### 2:00–2:35 — Restore connectivity and sync
**Show:** Disable airplane mode; show the connectivity indicator and automatic sync. Open History after status changes to confirmed. If photo included, show upload progress and attached proof.

**Narrate:** “Connectivity is restored. The app automatically batches the original scan ID and time to the API. It does not remove the queue row before confirmation. A successful scan is then eligible for a private evidence upload. The backend validates the QR, employee, active room and exact schedule occurrence, and database uniqueness makes retries idempotent.”

### 2:35–3:15 — Administrator Proof Trail
**Show:** Dashboard Proof Trail. Filter the room/date, open the newly confirmed record and show original scan time, sync time, employee, checklist, and photo if available. Show the related audit event.

**Narrate:** “In Proof Trail, this is the server-confirmed record. The dashboard shows the original device scan time separately from server sync time, the employee, room, checklist, evidence availability, and related audit event. Private images open through a short-lived signed link.”

### 3:15–3:50 — Export and audit verification
**Show:** Export the room/date period as CSV and PDF; open the actual downloaded files briefly. Open Audit Integrity and click Verify Chain.

**Narrate:** “I can download the selected room’s proof report as CSV or PDF. CSV cells are escaped and formula-prefixed values are neutralized. The Audit Integrity page recalculates the SHA-256 chain and reports the count and any first inconsistency. The chain is tamper-evident, not absolutely tamper-proof against privileged database access.”

### 3:50–4:25 — Rooms, schedules and repository
**Show:** Rooms & Schedules, display the printable QR card, briefly show schedule assignment, then show repository folders `mobile`, `backend`, `dashboard`, `supabase`, and docs.

**Narrate:** “Administrators manage rooms and secure QR tokens, daily or weekly staff schedules, overdue work and audit information. Schedule changes retain historical revisions. The repository separates the native client, API, dashboard, SQL migrations and setup documentation.”

### 4:25–4:40 — Close
**Show:** Return to overview.

**Narrate:** “The main technical decision is to persist offline scans before attempting network sync, then make the database transaction idempotent and append the audit event atomically. That lets the UI distinguish a locally saved scan from a verified cleaning.”

## Recording and upload

- Record an actual MP4 screen capture with clear voice-over; keep it 4–5 minutes.
- Do not include unredacted tokens, QR token strings, service keys, personal data, email inbox details, or Supabase secrets.
- Upload to an applicant-controlled Google Drive, Loom, or WeTransfer link and set the permission required by the challenge.
- README submission link: **Not recorded / not uploaded yet — add the genuine URL here after recording.**
