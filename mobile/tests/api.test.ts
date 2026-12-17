import { afterEach, expect, it, vi } from 'vitest';

vi.mock('../storage/session', () => ({
  clearSession: vi.fn(),
  readSession: vi.fn(),
  writeSession: vi.fn(),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('parses a successful JSON response only once', async () => {
  vi.stubEnv('EXPO_PUBLIC_API_URL', 'http://localhost:3000');
  const response = Response.json({ user: { role: 'staff' } });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response));

  const { apiPublicPost } = await import('../services/api');
  await expect(apiPublicPost('/auth/login', {})).resolves.toEqual({ user: { role: 'staff' } });
});
