import { describe, expect, it } from 'vitest';
import { normalizeScanRange } from './dateRange.js';

describe('scan date filters', () => {
  it('uses inclusive Cairo-local dates and a next-midnight exclusive end', () => {
    expect(normalizeScanRange('2026-12-16', '2026-12-16', 'Africa/Cairo')).toEqual({
      from: '2026-12-15T22:00:00.000Z', to: '2026-12-16T22:00:00.000Z', toExclusive: true,
    });
  });
  it('preserves exact ISO timestamp bounds as inclusive instants', () => {
    expect(normalizeScanRange('2026-12-16T00:00:00+02:00', '2026-12-16T23:00:00+02:00', 'Africa/Cairo')).toEqual({
      from: '2026-12-15T22:00:00.000Z', to: '2026-12-16T21:00:00.000Z', toExclusive: false,
    });
  });
  it('rejects an inverted range', () => {
    expect(() => normalizeScanRange('2026-12-17', '2026-12-16', 'Africa/Cairo')).toThrow('start date');
  });
});
