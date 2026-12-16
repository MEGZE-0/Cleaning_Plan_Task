import { createHash } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { normalizeScanRange } from '../utils/dateRange.js';
import { ApiError, notFound } from '../utils/errors.js';
import { parseInput } from '../utils/validation.js';
import { currentUser, throwRpcError } from './shared.js';

const uuid = z.string().uuid();
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const parsed = new Date(`${value}T00:00:00Z`); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; }, 'Expected a valid calendar date');
const datetimeOrDate = z.union([dateOnly, z.string().datetime({ offset: true })]);
const pagination = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20), from: datetimeOrDate.optional(), to: datetimeOrDate.optional() }).strict();
const scanItem = z.object({
  scan_id: uuid,
  qr_token: z.string().min(32).max(256),
  scanned_at: z.string().datetime({ offset: true }),
  checklist: z.record(z.string().regex(/^[a-z][a-z0-9_]{0,50}$/), z.boolean()).default({}),
}).strict();
const syncBody = z.object({ scans: z.array(scanItem).min(1).max(50) }).strict();
const scanBody = scanItem;
const scanParams = z.object({ id: uuid }).strict();
const listAdminQuery = pagination.extend({ room_id: uuid.optional(), employee_id: uuid.optional() }).strict();
function dateRange(query: { from?: string | undefined; to?: string | undefined }, app: FastifyInstance) {
  try { return normalizeScanRange(query.from, query.to, app.config.businessTimezone); }
  catch { throw new ApiError(400, 'Bad Request', 'The start date must not be after the end date.'); }
}

interface ScanPayload { scan_id: string; qr_token: string; scanned_at: string; checklist: Record<string, boolean>; }
async function submitScan(app: FastifyInstance, userId: string, item: ScanPayload): Promise<{ status: 'created' | 'existing'; scan: unknown }> {
  const { data, error } = await app.supabase.rpc('record_cleaning_scan', {
    p_scan_id: item.scan_id,
    p_qr_token: item.qr_token,
    p_scanned_at: item.scanned_at,
    p_checklist: item.checklist,
    p_user_id: userId,
    p_timezone: app.config.businessTimezone,
  });
  if (error) throwRpcError(error.message, error.code);
  if (!data || typeof data !== 'object' || !('scan' in data)) throw new ApiError(502, 'Bad Gateway', 'The scan service returned an invalid result.');
  return data as { status: 'created' | 'existing'; scan: unknown };
}
function fileExtension(bytes: Buffer, contentType: string): 'jpg' | 'png' | 'webp' | null {
  if (contentType === 'image/jpeg' && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (contentType === 'image/png' && bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (contentType === 'image/webp' && bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

export async function scanRoutes(app: FastifyInstance): Promise<void> {
  app.post('/scans', { preHandler: app.authenticate }, async (request, reply) => {
    const user = currentUser(request);
    const input = parseInput(scanBody, request.body);
    const result = await submitScan(app, user.id, input);
    return reply.status(result.status === 'created' ? 201 : 200).send(result);
  });

  app.post('/scans/sync', { preHandler: app.authenticate }, async (request) => {
    const user = currentUser(request);
    const input = parseInput(syncBody, request.body);
    const results = [];
    // Sequential ingestion keeps per-item results easy to reason about; database locking protects concurrent devices/retries.
    for (const item of input.scans) {
      try {
        const result = await submitScan(app, user.id, item);
        results.push({ scan_id: item.scan_id, status: result.status === 'created' ? 'synced' : 'duplicate', scan: result.scan });
      } catch (error) {
        if (error instanceof ApiError && error.statusCode < 500) results.push({ scan_id: item.scan_id, status: 'rejected', error: { statusCode: error.statusCode, message: error.message } });
        else results.push({ scan_id: item.scan_id, status: 'retry', error: { statusCode: 503, message: 'A temporary synchronization error occurred. The item remains queued for retry.' } });
      }
    }
    return { results, summary: { total: results.length, synced: results.filter((item) => item.status === 'synced' || item.status === 'duplicate').length, rejected: results.filter((item) => item.status === 'rejected').length, retry: results.filter((item) => item.status === 'retry').length } };
  });

  app.post('/scans/:id/photo', { preHandler: app.authenticate }, async (request) => {
    const user = currentUser(request);
    const { id: scanId } = parseInput(scanParams, request.params);
    const { data: scan, error: scanError } = await app.supabase.from('scans').select('id,user_id').eq('id', scanId).maybeSingle();
    if (scanError) throw new ApiError(502, 'Bad Gateway', 'The cleaning record could not be checked.');
    if (!scan) notFound('Cleaning record not found.');
    if (scan.user_id !== user.id || user.role !== 'staff') throw new ApiError(403, 'Forbidden', 'You can only attach evidence to your own cleaning record.');
    const part = await request.file();
    if (!part || part.fieldname !== 'photo') throw new ApiError(400, 'Bad Request', 'Attach one image using the photo field.');
    const bytes = await part.toBuffer();
    const extension = fileExtension(bytes, part.mimetype);
    if (!extension) throw new ApiError(400, 'Bad Request', 'Only validated JPEG, PNG, or WEBP images are accepted.');
    if (!bytes.length || bytes.length > app.config.maxUploadBytes) throw new ApiError(413, 'Payload Too Large', 'The evidence image exceeds the configured size limit.');
    const checksum = createHash('sha256').update(bytes).digest('hex');
    const storageKey = `${user.id}/${scanId}/${checksum}.${extension}`;
    const storage = app.supabase.storage.from('cleaning-proof');
    const { error: uploadError } = await storage.upload(storageKey, bytes, { contentType: part.mimetype, upsert: true, cacheControl: '3600' });
    if (uploadError) throw new ApiError(502, 'Bad Gateway', 'The proof image could not be stored. Retry when connectivity is available.');
    const { data, error } = await app.supabase.rpc('attach_scan_photo', { p_scan_id: scanId, p_user_id: user.id, p_storage_key: storageKey });
    if (error) {
      // Remove an unreferenced object only when PostgreSQL definitively rejected the call.
      // A transport/5xx error may follow a committed RPC, so deleting here could break a valid row.
      if (error.code === 'P0001' || error.code === '23514' || error.code === '42501') await storage.remove([storageKey]);
      throwRpcError(error.message, error.code);
    }
    return { scan_id: scanId, photo_url: (data as { photo_url?: string }).photo_url ?? storageKey, status: (data as { status?: string }).status ?? 'attached' };
  });

  app.get('/scans/:id/photo-url', { preHandler: app.authenticate }, async (request) => {
    const user = currentUser(request);
    const { id } = parseInput(scanParams, request.params);
    const { data: scan, error } = await app.supabase.from('scans').select('id,user_id,photo_url').eq('id', id).maybeSingle();
    if (error) throw new ApiError(502, 'Bad Gateway', 'The proof record could not be loaded.');
    if (!scan) notFound('Cleaning record not found.');
    if (user.role !== 'admin' && scan.user_id !== user.id) throw new ApiError(403, 'Forbidden', 'You cannot access this proof image.');
    if (!scan.photo_url) notFound('No proof image is attached to this record.');
    const { data: signed, error: signedError } = await app.supabase.storage.from('cleaning-proof').createSignedUrl(scan.photo_url, 60);
    if (signedError || !signed?.signedUrl) throw new ApiError(502, 'Bad Gateway', 'A private proof-image link could not be created.');
    return { url: signed.signedUrl, expires_in: 60 };
  });

  app.get('/scans/:id/audit', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const { id } = parseInput(scanParams, request.params);
    const { data: record, error: recordError } = await app.supabase.from('scans').select('id').eq('id', id).maybeSingle();
    if (recordError) throw new ApiError(502, 'Bad Gateway', 'The cleaning record could not be loaded.');
    if (!record) notFound('Cleaning record not found.');
    const { data, error } = await app.supabase.from('audit_log').select('id,sequence,scan_id,actor_id,action,created_at,prev_hash,hash').eq('scan_id', id).order('sequence');
    if (error) throw new ApiError(502, 'Bad Gateway', 'Related audit events could not be loaded.');
    return { items: data ?? [] };
  });

  app.get('/scans/my', { preHandler: app.authenticate }, async (request) => {
    const user = currentUser(request);
    const query = parseInput(pagination, request.query);
    const range = dateRange(query, app);
    let builder = app.supabase.from('scans').select('id,room_id,user_id,schedule_id,occurrence_date,scanned_at,synced_at,checklist,photo_url,schedule_snapshot,rooms(name,floor)', { count: 'exact' }).eq('user_id', user.id);
    if (range.from) builder = builder.gte('scanned_at', range.from);
    if (range.to) builder = range.toExclusive ? builder.lt('scanned_at', range.to) : builder.lte('scanned_at', range.to);
    const { data, error, count } = await builder.order('scanned_at', { ascending: false }).range((query.page - 1) * query.limit, query.page * query.limit - 1);
    if (error) throw new ApiError(502, 'Bad Gateway', 'Cleaning history could not be loaded.');
    return { items: (data ?? []).map((scan) => ({ ...scan, has_photo: Boolean(scan.photo_url) })), page: query.page, limit: query.limit, total: count ?? 0, pages: Math.ceil((count ?? 0) / query.limit) };
  });

  app.get('/scans', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const query = parseInput(listAdminQuery, request.query);
    const range = dateRange(query, app);
    let builder = app.supabase.from('scans').select('id,room_id,user_id,schedule_id,occurrence_date,scanned_at,synced_at,checklist,photo_url,schedule_snapshot,rooms(name,floor),profiles!scans_user_id_fkey(name,email)', { count: 'exact' });
    if (query.room_id) builder = builder.eq('room_id', query.room_id);
    if (query.employee_id) builder = builder.eq('user_id', query.employee_id);
    if (range.from) builder = builder.gte('scanned_at', range.from);
    if (range.to) builder = range.toExclusive ? builder.lt('scanned_at', range.to) : builder.lte('scanned_at', range.to);
    const { data, error, count } = await builder.order('scanned_at', { ascending: false }).range((query.page - 1) * query.limit, query.page * query.limit - 1);
    if (error) throw new ApiError(502, 'Bad Gateway', 'Cleaning proof records could not be loaded.');
    return { items: (data ?? []).map((scan) => ({ ...scan, has_photo: Boolean(scan.photo_url) })), page: query.page, limit: query.limit, total: count ?? 0, pages: Math.ceil((count ?? 0) / query.limit) };
  });
}
