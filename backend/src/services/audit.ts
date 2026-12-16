import { createHash } from 'node:crypto';

export const AUDIT_GENESIS_HASH = createHash('sha256').update('cleaning-plan-audit-v1-genesis', 'utf8').digest('hex');
export interface AuditEventForHash { sequence: number; scan_id: string; actor_id: string; action: string; created_at: string; prev_hash: string; }
/** Test/reference serializer matching public.audit_event_hash; DB verification is authoritative. */
export function canonicalAuditTimestamp(value: string): string {
  const match = /^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d:\d\d)(?:\.(\d+))?(Z|[+-]\d\d(?::?\d\d)?)?$/.exec(value);
  if (!match) throw new Error('Invalid audit timestamp');
  const milliseconds = new Date(value).getTime();
  if (!Number.isFinite(milliseconds)) throw new Error('Invalid audit timestamp');
  // The database function formats six fractional digits. JS source strings may only retain milliseconds.
  const fraction = (match[3] ?? '').padEnd(6, '0').slice(0, 6);
  const date = new Date(milliseconds).toISOString().slice(0, 19);
  return `${date}.${fraction}`;
}
export function computeAuditHash(event: AuditEventForHash): string {
  const payload = [String(event.sequence), event.scan_id, event.actor_id, event.action, canonicalAuditTimestamp(event.created_at), event.prev_hash].join('|');
  return createHash('sha256').update(payload, 'utf8').digest('hex');
}
