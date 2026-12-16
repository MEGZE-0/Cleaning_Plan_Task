import { describe, expect, it } from 'vitest';
import { AUDIT_GENESIS_HASH, computeAuditHash } from './audit.js';
const event = { sequence: 1, scan_id: '00000000-0000-4000-8000-000000000001', actor_id: '00000000-0000-4000-8000-000000000002', action: 'scan.confirmed', created_at: '2026-12-16T09:30:00.123456Z', prev_hash: AUDIT_GENESIS_HASH };
describe('canonical audit hashing reference', () => {
  it('produces a deterministic 64-character SHA-256 digest', () => { expect(computeAuditHash(event)).toBe(computeAuditHash(event)); expect(computeAuditHash(event)).toMatch(/^[a-f0-9]{64}$/); });
  it('binds the event order and content into the digest', () => { expect(computeAuditHash({ ...event, sequence: 2 })).not.toBe(computeAuditHash(event)); expect(computeAuditHash({ ...event, action: 'scan.photo_attached' })).not.toBe(computeAuditHash(event)); });
});
