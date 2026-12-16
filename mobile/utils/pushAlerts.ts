export function resolveExpoProjectId(envProjectId?: string, extraProjectId?: string, easProjectId?: string): string | undefined {
  return envProjectId?.trim() || extraProjectId?.trim() || easProjectId?.trim() || undefined;
}

export function isExpoPushToken(value: string): boolean {
  return /^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\](?![\s\S])/.test(value);
}

export function isOverdueNotificationData(value: unknown): boolean {
  return Boolean(value && typeof value === 'object' && 'type' in value && value.type === 'overdue_cleaning');
}
