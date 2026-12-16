import { describe, expect, it } from 'vitest';
import { createProofCsv, createProofPdf, checklistSummary, type ProofExportRow } from './exports.js';
const rows: ProofExportRow[] = [{ id: 'scan-1', room_name: '=CMD(1+1)', floor: '2', employee_name: 'O\"Brien, Staff', employee_email: 'cleaner@example.test', scanned_at: '2026-12-15T09:05:00.000Z', synced_at: '2026-12-15T09:10:00.000Z', occurrence_date: '2026-12-15', checklist: { floor_cleaned: true, waste_removed: false }, photo_url: 'private/user/scan/hash.jpg', audit_status: 'Confirmed' }];
describe('proof exports', () => {
  it('neutralizes spreadsheet formulas and properly quotes CSV values', () => {
    const csv = createProofCsv(rows);
    expect(csv).toContain("'=CMD(1+1)");
    expect(csv).toContain('"O\""Brien, Staff"');
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });
  it('summarizes checklist values', () => { expect(checklistSummary({ floor_cleaned: true, waste_removed: false })).toBe('Floor cleaned: Yes; Waste removed: No'); });
  it('generates a real PDF file with a valid header', async () => {
    const pdf = await createProofPdf(rows, { name: 'Room A', floor: '2' }, { from: '2026-12-01', to: '2026-12-15' }, new Date('2026-12-16T00:00:00Z'), true);
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.length).toBeGreaterThan(500);
  });
});
