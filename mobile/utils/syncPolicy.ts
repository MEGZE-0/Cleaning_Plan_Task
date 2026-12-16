export function queueBelongsTo(queueOwnerId: string, authenticatedUserId: string): boolean { return queueOwnerId === authenticatedUserId; }
export function retryDelayMs(attempts: number): number { return Math.min(5 * 60_000, 1500 * (2 ** Math.min(Math.max(attempts, 0), 8))); }
