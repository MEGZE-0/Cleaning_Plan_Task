import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';
import { buildApp } from '../app.js';
import type { AuthenticatedUser } from '../types/domain.js';

const testConfig: AppConfig = { port: 3000, nodeEnv: 'test', supabaseUrl: 'https://example.supabase.co', supabaseAnonKey: 'anon', supabaseServiceRoleKey: 'service', businessTimezone: 'Africa/Cairo', corsOrigins: [], trustedProxyAddresses: [], maxUploadBytes: 8 * 1024 * 1024, overdueNotificationsEnabled: false, overdueNotificationIntervalMs: 60_000 };
function makeQuery(profile: AuthenticatedUser | null) {
  const query: Record<string, unknown> = {};
  for (const method of ['select', 'eq', 'order', 'range', 'limit', 'in', 'gte', 'lte', 'lt', 'or', 'ilike', 'neq', 'insert', 'update', 'delete', 'upsert']) query[method] = () => query;
  query.maybeSingle = async () => ({ data: profile, error: null });
  query.single = async () => ({ data: null, error: null });
  query.then = (resolve: (value: unknown) => unknown) => Promise.resolve({ data: [], error: null, count: 0 }).then(resolve);
  return query;
}
function fakeClient(options: { role?: 'staff' | 'admin'; authError?: boolean; rpc?: (name: string, args: Record<string, unknown>) => Promise<unknown> } = {}) {
  const profile = options.role ? { id: '00000000-0000-4000-8000-000000000001', name: 'Test User', email: 'test@example.test', role: options.role } : null;
  return {
    auth: {
      getUser: vi.fn(async () => options.authError ? { data: { user: null }, error: new Error('expired') } : { data: { user: { id: profile?.id } }, error: null }),
      signInWithPassword: vi.fn(async () => ({ data: { user: null, session: null }, error: new Error('invalid login') })),
      refreshSession: vi.fn(async () => ({ data: { user: null, session: null }, error: new Error('expired') })),
    },
    from: vi.fn(() => makeQuery(profile)),
    rpc: vi.fn(options.rpc ?? (async () => ({ data: { status: 'created', scan: { id: 'ok' } }, error: null }))),
    storage: { from: vi.fn(() => ({ upload: vi.fn(), createSignedUrl: vi.fn(), remove: vi.fn() })) },
  };
}
async function createTestApp(role?: 'staff' | 'admin', options: { authError?: boolean; rpc?: (name: string, args: Record<string, unknown>) => Promise<unknown> } = {}) {
  const service = fakeClient({ ...(role ? { role } : {}), ...options });
  const anon = fakeClient();
  const app = await buildApp({ config: testConfig, supabase: service as never, supabaseAnon: anon as never });
  return { app, service, anon };
}
let currentApp: FastifyInstance | undefined;
afterEach(async () => { await currentApp?.close(); currentApp = undefined; });

describe('Fastify API boundary', () => {
  it('forwards short opaque refresh tokens to Supabase for validation', async () => {
    const { app, anon } = await createTestApp(); currentApp = app;
    const token = 'opaque123456';
    const response = await app.inject({ method: 'POST', url: '/auth/refresh', payload: { refresh_token: token } });
    expect(response.statusCode).toBe(401);
    expect(anon.auth.refreshSession).toHaveBeenCalledWith({ refresh_token: token });
  });
  it('serves a liveness endpoint without credentials', async () => {
    const { app } = await createTestApp(); currentApp = app;
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200); expect(response.json().status).toBe('ok');
  });
  it('rejects malformed registration input before contacting Auth', async () => {
    const { app } = await createTestApp(); currentApp = app;
    const response = await app.inject({ method: 'POST', url: '/auth/register', payload: { name: '', email: 'bad', password: 'short', role: 'admin' } });
    expect(response.statusCode).toBe(400); expect(response.json()).toMatchObject({ error: 'Bad Request' });
  });
  it('rejects requests without a bearer token and rejects expired JWTs', async () => {
    const noToken = await createTestApp('staff'); currentApp = noToken.app;
    expect((await noToken.app.inject({ method: 'GET', url: '/auth/me' })).statusCode).toBe(401);
    await noToken.app.close(); currentApp = undefined;
    const expired = await createTestApp('staff', { authError: true }); currentApp = expired.app;
    expect((await expired.app.inject({ method: 'GET', url: '/auth/me', headers: { authorization: 'Bearer expired-token' } })).statusCode).toBe(401);
  });
  it('blocks a staff JWT from administrator-only room management', async () => {
    const { app } = await createTestApp('staff'); currentApp = app;
    const response = await app.inject({ method: 'GET', url: '/rooms', headers: { authorization: 'Bearer valid-test-token' } });
    expect(response.statusCode).toBe(403); expect(response.json().message).toContain('Administrator');
  });
  it('returns the documented JSON error when push-token registration is rate limited', async () => {
    const { app } = await createTestApp('admin'); currentApp = app;
    const payload = { expo_push_token: `ExpoPushToken[${'x'.repeat(24)}]`, device_id: '00000000-0000-4000-8000-000000000001' };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await app.inject({ method: 'POST', url: '/notifications/push-token', headers: { authorization: 'Bearer valid-test-token' }, payload });
      expect(response.statusCode).toBe(403);
    }
    const limited = await app.inject({ method: 'POST', url: '/notifications/push-token', headers: { authorization: 'Bearer valid-test-token' }, payload });
    expect(limited.statusCode).toBe(429);
    expect(limited.json()).toMatchObject({ statusCode: 429, error: 'Too Many Requests', message: expect.any(String) });
  });
  it('rejects administrator push-token registration and malformed Expo tokens', async () => {
    const admin = await createTestApp('admin'); currentApp = admin.app;
    const token = `ExpoPushToken[${'x'.repeat(24)}]`;
    const headers = { authorization: 'Bearer valid-test-token' };
    const payload = { expo_push_token: token, device_id: '00000000-0000-4000-8000-000000000001' };
    const forbidden = await admin.app.inject({ method: 'POST', url: '/notifications/push-token', headers, payload });
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.json().message).toContain('Only cleaning staff');
    await admin.app.close(); currentApp = undefined;

    const staff = await createTestApp('staff'); currentApp = staff.app;
    const invalid = await staff.app.inject({ method: 'POST', url: '/notifications/push-token', headers, payload: { ...payload, expo_push_token: `${token}\n` } });
    expect(invalid.statusCode).toBe(400);
  });
  it('returns individual success and rejection outcomes for offline batch sync', async () => {
    const rpc = vi.fn(async (_name: string, args: Record<string, unknown>) => args.p_qr_token === 'x'.repeat(32)
      ? { data: null, error: { message: 'INVALID_QR' } }
      : { data: { status: 'created', scan: { id: args.p_scan_id } }, error: null });
    const { app, service } = await createTestApp('staff', { rpc }); currentApp = app;
    const payload = { scans: [
      { scan_id: '00000000-0000-4000-8000-000000000011', qr_token: 'x'.repeat(32), scanned_at: '2026-12-16T08:15:00.000Z', checklist: {} },
      { scan_id: '00000000-0000-4000-8000-000000000012', qr_token: 'y'.repeat(32), scanned_at: '2026-12-16T08:15:00.000Z', checklist: { floor_cleaned: true } },
    ] };
    const response = await app.inject({ method: 'POST', url: '/scans/sync', headers: { authorization: 'Bearer valid-test-token' }, payload });
    expect(response.statusCode).toBe(200);
    expect(response.json().summary).toMatchObject({ total: 2, synced: 1, rejected: 1, retry: 0 });
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(service.auth.getUser).toHaveBeenCalled();
  });
  it('marks transient database failures as retryable instead of rejecting offline work', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: { code: '57014', message: 'statement timeout' } }));
    const { app } = await createTestApp('staff', { rpc }); currentApp = app;
    const response = await app.inject({ method: 'POST', url: '/scans/sync', headers: { authorization: 'Bearer valid-test-token' }, payload: { scans: [
      { scan_id: '00000000-0000-4000-8000-000000000013', qr_token: 'z'.repeat(32), scanned_at: '2026-12-16T08:15:00.000Z', checklist: {} },
    ] } });
    expect(response.statusCode).toBe(200);
    expect(response.json().results[0]).toMatchObject({ status: 'retry', error: { statusCode: 503 } });
    expect(response.json().summary).toMatchObject({ total: 1, synced: 0, rejected: 0, retry: 1 });
  });
});
