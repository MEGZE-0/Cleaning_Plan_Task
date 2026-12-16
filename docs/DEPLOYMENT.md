# Deployment notes

## Recommended topology

- Host Fastify on a Node 22 service behind TLS; bind `0.0.0.0`, set `PORT`, restrict `CORS_ORIGINS` to the dashboard and approved native/web origins, and set `TRUSTED_PROXY_ADDRESSES` to the precise reverse-proxy IP/CIDR list only when applicable (otherwise forwarded headers are ignored).
- Host the Vite dashboard as static files behind a web server. Proxy `/api/*` to the Fastify service and strip `/api`, or set `VITE_API_URL` to the API's HTTPS origin at build time.
- Build mobile binaries with EAS or native Expo prebuild. SQLCipher and camera are native capabilities; test a development/production build, not web preview or Expo Go.
- Supabase provides PostgreSQL, Auth, Storage and optionally Realtime. Apply migrations before deploying API code.

## Environment and secret handling

Backend secret manager: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`; operational values `PORT`, `NODE_ENV=production`, `BUSINESS_TIMEZONE`, `CORS_ORIGINS`, `MAX_UPLOAD_BYTES`, `PASSWORD_RESET_REDIRECT_URL`. To enable the optional overdue-push worker, apply the migration and set `ENABLE_OVERDUE_NOTIFICATIONS=true`; tune `OVERDUE_NOTIFICATION_INTERVAL_MS` (minimum 30 seconds). `EXPO_PUSH_ACCESS_TOKEN` is optional and backend-only. Keep seed-account variables out of production.

Dashboard build-time public values: `VITE_API_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`. Mobile build-time public values: `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`; a linked Expo EAS project also requires the public `EXPO_PUBLIC_EAS_PROJECT_ID` to register push tokens. Neither client gets the service key.

## Commands

```bash
npm ci
npm run typecheck
npm test
npm run build
npm start --workspace=backend
npm run preview --workspace=dashboard -- --host 0.0.0.0
```

For app-store distribution, configure bundle IDs, EAS project, signing, privacy disclosures, deep links, camera/photo permissions, and APNs/FCM notification credentials. The optional overdue worker is implemented but disabled by default; enable it only after applying the migration and testing a registered device.

## Operations

- Monitor `/health`, API 4xx/5xx rates, storage failures, Auth availability, and audit verification results.
- Set upload limit to the same size or lower than the Supabase bucket limit.
- Retain encrypted database backups and rotate leaked service credentials. Limit service-role key access to the API and approved seed operator.
- For stronger audit assurances, export signed chain-head checkpoints to an independent immutable system.
- Production deployment, migration execution, TLS, real device builds, and Supabase Auth email delivery remain operator verification tasks; no deployment is claimed from this repository-only session.
