import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import { getDatabase } from '../storage/database';
import type { ApiPage, PendingScan, ScanChecklist, ScanHistoryItem } from '../types';
import { apiGet, apiPostForUser, uploadPhoto } from './api';
import { retryDelayMs } from '../utils/syncPolicy';

export interface QueueInput { ownerId: string; qrToken: string; scannedAt: string; checklist: ScanChecklist; photoUri: string | null; }
export async function queueScan(input: QueueInput): Promise<string> {
  const scanId = Crypto.randomUUID();
  let storedPhoto: string | null = null;
  if (input.photoUri) {
    const info = await FileSystem.getInfoAsync(input.photoUri);
    if (!info.exists || typeof info.size !== 'number' || info.size > 8 * 1024 * 1024) throw new Error('The proof image must be available and smaller than 8 MB.');
    const extension = input.photoUri.split('.').pop()?.split('?')[0]?.toLowerCase();
    if (!['jpg', 'jpeg', 'png', 'webp'].includes(extension ?? '')) throw new Error('Choose a JPEG, PNG, or WEBP proof image.');
    const directory = `${FileSystem.documentDirectory}cleaning-proof/`;
    await FileSystem.makeDirectoryAsync(directory, { intermediates: true });
    storedPhoto = `${directory}${scanId}.${extension === 'jpeg' ? 'jpg' : extension}`;
    await FileSystem.copyAsync({ from: input.photoUri, to: storedPhoto });
  }
  const db = await getDatabase();
  await db.runAsync(`INSERT INTO pending_scans (scan_id,owner_id,qr_token,scanned_at,checklist,photo_uri,status,attempts,next_attempt_at,last_error,created_at)
    VALUES (?,?,?,?,?,?, 'queued',0,0,NULL,?)`, scanId, input.ownerId, input.qrToken, input.scannedAt, JSON.stringify(input.checklist), storedPhoto, Date.now());
  return scanId;
}
export async function pendingScans(ownerId: string): Promise<PendingScan[]> {
  const db = await getDatabase();
  return await db.getAllAsync<PendingScan>('SELECT * FROM pending_scans WHERE owner_id = ? ORDER BY created_at DESC', ownerId);
}
export async function pendingCount(ownerId: string): Promise<number> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM pending_scans WHERE owner_id = ? AND status <> 'rejected'", ownerId);
  return row?.count ?? 0;
}
function retryAt(attempts: number): number { return Date.now() + retryDelayMs(attempts); }
export interface SyncSummary { synced: number; rejected: number; retrying: number; }
const syncPromises = new Map<string, Promise<SyncSummary>>();
export async function synchronizePendingScans(ownerId: string, onUploadProgress?: (scanId: string, progress: number) => void): Promise<SyncSummary> {
  const inFlight = syncPromises.get(ownerId);
  if (inFlight) return inFlight;
  const operation = (async () => {
    const db = await getDatabase();
    const due = await db.getAllAsync<PendingScan>("SELECT * FROM pending_scans WHERE owner_id = ? AND status IN ('queued','retry','photo_pending') AND next_attempt_at <= ? ORDER BY created_at ASC LIMIT 50", ownerId, Date.now());
    if (!due.length) return { synced: 0, rejected: 0, retrying: 0 };
    const scanRows = due.filter((item) => item.status !== 'photo_pending');
    let synced = 0, rejected = 0, retrying = 0;
    if (scanRows.length) {
      await db.withTransactionAsync(async () => {
        for (const item of scanRows) await db.runAsync("UPDATE pending_scans SET status='syncing' WHERE scan_id=? AND owner_id=?", item.scan_id, ownerId);
      });
      try {
        const response = await apiPostForUser<{ results: Array<{ scan_id: string; status: 'synced' | 'duplicate' | 'rejected' | 'retry'; error?: { message?: string; statusCode?: number } }> }>('/scans/sync', {
          scans: scanRows.map((item) => ({ scan_id: item.scan_id, qr_token: item.qr_token, scanned_at: item.scanned_at, checklist: JSON.parse(item.checklist) as ScanChecklist })),
        }, ownerId);
        const byId = new Map(response.results.map((result) => [result.scan_id, result]));
        for (const item of scanRows) {
          const result = byId.get(item.scan_id);
          if (result?.status === 'synced' || result?.status === 'duplicate') {
            synced += 1;
            if (item.photo_uri) {
              await db.runAsync("UPDATE pending_scans SET status='photo_pending',last_error=NULL,attempts=0,next_attempt_at=0 WHERE scan_id=? AND owner_id=?", item.scan_id, ownerId);
            } else {
              await db.runAsync('DELETE FROM pending_scans WHERE scan_id=? AND owner_id=?', item.scan_id, ownerId);
            }
          } else if (result?.status === 'rejected') {
            rejected += 1;
            await db.runAsync("UPDATE pending_scans SET status='rejected',last_error=?,attempts=attempts+1 WHERE scan_id=? AND owner_id=?", result.error?.message ?? 'The server permanently rejected this scan.', item.scan_id, ownerId);
          } else {
            retrying += 1;
            const attempts = item.attempts + 1;
            await db.runAsync("UPDATE pending_scans SET status='retry',attempts=?,next_attempt_at=?,last_error=? WHERE scan_id=? AND owner_id=?", attempts, retryAt(attempts), result?.error?.message ?? 'Temporary synchronization failure.', item.scan_id, ownerId);
          }
        }
      } catch (error) {
        retrying += scanRows.length;
        for (const item of scanRows) {
          const attempts = item.attempts + 1;
          await db.runAsync("UPDATE pending_scans SET status='retry',attempts=?,next_attempt_at=?,last_error=? WHERE scan_id=? AND owner_id=?", attempts, retryAt(attempts), error instanceof Error ? error.message : 'Temporary synchronization failure.', item.scan_id, ownerId);
        }
      }
    }
    const photoRows = await db.getAllAsync<PendingScan>("SELECT * FROM pending_scans WHERE owner_id=? AND status='photo_pending' AND next_attempt_at<=? ORDER BY created_at ASC LIMIT 20", ownerId, Date.now());
    for (const item of photoRows) {
      if (!item.photo_uri) { await db.runAsync('DELETE FROM pending_scans WHERE scan_id=? AND owner_id=?', item.scan_id, ownerId); continue; }
      try {
        await uploadPhoto(`/scans/${item.scan_id}/photo`, item.photo_uri, ownerId, (progress) => onUploadProgress?.(item.scan_id, progress));
        await FileSystem.deleteAsync(item.photo_uri, { idempotent: true });
        await db.runAsync('DELETE FROM pending_scans WHERE scan_id=? AND owner_id=?', item.scan_id, ownerId);
      } catch (error) {
        const attempts = item.attempts + 1;
        await db.runAsync("UPDATE pending_scans SET status='photo_pending',attempts=?,next_attempt_at=?,last_error=? WHERE scan_id=? AND owner_id=?", attempts, retryAt(attempts), error instanceof Error ? error.message : 'Photo upload could not complete.', item.scan_id, ownerId);
        retrying += 1;
      }
    }
    return { synced, rejected, retrying };
  })();
  syncPromises.set(ownerId, operation);
  try { return await operation; }
  finally { if (syncPromises.get(ownerId) === operation) syncPromises.delete(ownerId); }
}
export async function history(page: number, from: string, to: string): Promise<ApiPage<ScanHistoryItem>> {
  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (from) params.set('from', from);
  if (to) params.set('to', to);
  return await apiGet<ApiPage<ScanHistoryItem>>(`/scans/my?${params.toString()}`);
}
export function defaultChecklist(): ScanChecklist { return { floor_cleaned: false, surfaces_cleaned: false, waste_removed: false, supplies_replenished: false, final_inspection: false }; }
