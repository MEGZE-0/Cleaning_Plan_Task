import { stringify } from 'csv-stringify/sync';
import PDFDocument from 'pdfkit';

export interface ProofExportRow {
  id: string; room_name: string; floor: string; employee_name: string; employee_email: string;
  scanned_at: string; synced_at: string; occurrence_date: string; checklist: Record<string, unknown>;
  photo_url: string | null; audit_status: string;
}
const labels: Record<string, string> = { floor_cleaned: 'Floor cleaned', surfaces_cleaned: 'Surfaces cleaned', waste_removed: 'Waste removed', supplies_replenished: 'Supplies replenished', final_inspection: 'Final inspection' };
export function checklistSummary(checklist: Record<string, unknown>): string {
  return Object.entries(checklist).map(([key, value]) => `${labels[key] ?? key}: ${value === true ? 'Yes' : value === false ? 'No' : String(value)}`).join('; ');
}
function safeCell(value: unknown): string {
  const text = value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value);
  return /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
}
export function createProofCsv(rows: ProofExportRow[]): string {
  const columns: (keyof ProofExportRow | 'checklist_summary' | 'photo_available')[] = ['id', 'room_name', 'floor', 'employee_name', 'employee_email', 'scanned_at', 'synced_at', 'occurrence_date', 'checklist_summary', 'photo_available', 'audit_status'];
  const values = rows.map((row) => columns.map((column) => safeCell(column === 'checklist_summary' ? checklistSummary(row.checklist) : column === 'photo_available' ? Boolean(row.photo_url) : row[column as keyof ProofExportRow])));
  return stringify([columns, ...values], { bom: true, quoted: true, record_delimiter: 'windows' });
}
export async function createProofPdf(rows: ProofExportRow[], room: { name: string; floor: string }, period: { from: string; to: string }, generatedAt: Date, auditVerified: boolean): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Cleaning proof — ${room.name}`, Author: 'Cleaning Plan Manager' } });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));
  const finished = new Promise<Buffer>((resolve, reject) => { doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  doc.fontSize(20).fillColor('#0f172a').text('Cleaning Proof Report');
  doc.moveDown(0.35).fontSize(11).fillColor('#475569').text(`${room.name} · Floor ${room.floor}`);
  doc.text(`Period: ${period.from} to ${period.to}`);
  doc.text(`Generated: ${generatedAt.toISOString()}`);
  doc.text(`Audit-chain verification at export: ${auditVerified ? 'Valid' : 'Invalid or unavailable'}`);
  doc.moveDown().strokeColor('#0f766e').moveTo(48, doc.y).lineTo(547, doc.y).stroke().moveDown();
  if (rows.length === 0) doc.fontSize(11).fillColor('#64748b').text('No confirmed cleanings were found for this room and period.');
  rows.forEach((row, index) => {
    if (doc.y > 690) { doc.addPage(); }
    doc.fontSize(12).fillColor('#0f172a').text(`${index + 1}. ${row.employee_name} · ${new Date(row.scanned_at).toLocaleString('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })} UTC`, { continued: false });
    doc.fontSize(9).fillColor('#475569').text(`Occurrence: ${row.occurrence_date} | Synced: ${row.synced_at} | Scan ID: ${row.id}`);
    doc.text(`Checklist: ${checklistSummary(row.checklist) || 'Not completed'}`);
    doc.text(`Proof photo: ${row.photo_url ? 'Available (private; open in authorized dashboard)' : 'Not attached'} | Audit: ${row.audit_status}`);
    doc.moveDown(0.65);
  });
  doc.end();
  return finished;
}
