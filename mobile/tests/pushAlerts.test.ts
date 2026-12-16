import { describe, expect, it } from 'vitest';
import { isExpoPushToken, isOverdueNotificationData, resolveExpoProjectId } from '../utils/pushAlerts';

describe('mobile push-alert helpers', () => {
  it('prefers a trimmed public EAS project id and falls back to app config', () => {
    expect(resolveExpoProjectId('  env-project  ', 'config-project', 'manifest-project')).toBe('env-project');
    expect(resolveExpoProjectId('', ' config-project ', 'manifest-project')).toBe('config-project');
    expect(resolveExpoProjectId(undefined, undefined, ' manifest-project ')).toBe('manifest-project');
    expect(resolveExpoProjectId()).toBeUndefined();
  });

  it('accepts only Expo push-token shapes', () => {
    expect(isExpoPushToken('ExpoPushToken[abc_123-xyz]')).toBe(true);
    expect(isExpoPushToken('ExponentPushToken[abc123]')).toBe(true);
    expect(isExpoPushToken('ExpoPushToken[]')).toBe(false);
    expect(isExpoPushToken('ExpoPushToken[abc]\n')).toBe(false);
    expect(isExpoPushToken('not-a-token')).toBe(false);
  });

  it('recognizes only the expected overdue-alert payload', () => {
    expect(isOverdueNotificationData({ type: 'overdue_cleaning', roomId: 'room-a' })).toBe(true);
    expect(isOverdueNotificationData({ type: 'other' })).toBe(false);
    expect(isOverdueNotificationData(null)).toBe(false);
    expect(isOverdueNotificationData('overdue_cleaning')).toBe(false);
  });
});
