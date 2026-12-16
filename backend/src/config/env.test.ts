import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

describe('backend configuration', () => {
  it('keeps the optional overdue push worker disabled by default', () => {
    const config = loadConfig({}, false);
    expect(config.overdueNotificationsEnabled).toBe(false);
    expect(config.overdueNotificationIntervalMs).toBe(60_000);
    expect(config.expoPushAccessToken).toBeUndefined();
  });

  it('treats empty optional env-example fields as unset', () => {
    const config = loadConfig({
      SUPABASE_URL: '', SUPABASE_ANON_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '',
      PASSWORD_RESET_REDIRECT_URL: '', EXPO_PUSH_ACCESS_TOKEN: '',
    }, false);
    expect(config.passwordResetRedirectUrl).toBeUndefined();
    expect(config.expoPushAccessToken).toBeUndefined();
  });

  it('accepts explicit push worker settings without requiring an Expo access token', () => {
    const config = loadConfig({ ENABLE_OVERDUE_NOTIFICATIONS: 'true', OVERDUE_NOTIFICATION_INTERVAL_MS: '90000' }, false);
    expect(config.overdueNotificationsEnabled).toBe(true);
    expect(config.overdueNotificationIntervalMs).toBe(90_000);
  });

  it('rejects an unsafe polling interval', () => {
    expect(() => loadConfig({ OVERDUE_NOTIFICATION_INTERVAL_MS: '1000' }, false)).toThrow(/OVERDUE_NOTIFICATION_INTERVAL_MS/);
  });
});
