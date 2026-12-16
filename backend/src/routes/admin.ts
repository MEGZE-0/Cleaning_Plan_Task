import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { ProofExportRow } from '../services/exports.js';
import { createProofCsv, createProofPdf } from '../services/exports.js';
import { generateOccurrences, localDateString, localDateTimeToUtc, addLocalDays } from '../services/scheduling.js';
import type { ScheduleLike } from '../types/domain.js';
import { ApiError, conflict, notFound } from '../utils/errors.js';
import { parseInput } from '../utils/validation.js';
import { currentUser } from './shared.js';

const uuid = z.string().uuid();
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const parsed = new Date(`${value}T00:00:00Z`); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; }, 'Expected a valid calendar date');
const pagination = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(30) });
const overdueQuery = z.object({ date: date.optional(), from: date.optional(), to: date.optional(), room_id: uuid.optional(), employee_id: uuid.optional(), floor: z.string().max(40).optional(), status: z.enum(['due', 'done', 'overdue', 'missed']).optional() }).strict();
const exportQuery = z.object({ room_id: uuid, from: date, to: date, format: z.enum(['pdf', 'csv']) }).strict();
const auditQuery = pagination.strict();
function isExpoPushToken(value: string): boolean { return /^(?:Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\](?![\s\S])/.test(value); }
const pushTokenSchema = z.object({ expo_push_token: z.string().min(20).max(256).refine(isExpoPushToken, 'Expected an Expo push token'), device_id: z.string().uuid().optional() }).strict();

interface ReportOccurrence {
  schedule_id: string; room_id: string; assigned_to?: string; occurrence_date: string; window_start: string; window_end: string;
  starts_at: string; ends_at: string; status: string; scanned_at?: string; room?: { name: string; floor: string }; employee?: { id: string; name: string; email: string };
}
async function loadOccurrences(app: FastifyInstance, from: string, to: string): Promise<ReportOccurrence[]> {
  const { data: revisions, error } = await app.supabase.from('cleaning_schedule_revisions')
    .select('schedule_id,room_id,assigned_to,frequency,days_of_week,window_start,window_end,is_active,valid_from,valid_until')
    .eq('is_active', true).lte('valid_from', to).or(`valid_until.is.null,valid_until.gte.${from}`);
  if (error) throw new ApiError(502, 'Bad Gateway', 'Schedule occurrences could not be calculated.');
  const inRange = (revisions ?? []).map((revision) => ({ ...revision, id: revision.schedule_id, effective_from: revision.valid_from, effective_until: revision.valid_until })) as ScheduleLike[];
  const { data: scans, error: scanError } = await app.supabase.from('scans').select('schedule_id,occurrence_date,scanned_at').gte('occurrence_date', from).lte('occurrence_date', to);
  if (scanError) throw new ApiError(502, 'Bad Gateway', 'Cleaning completion data could not be loaded.');
  const scansByOccurrence = new Map((scans ?? []).map((scan) => [`${scan.schedule_id}:${scan.occurrence_date}`, scan]));
  const completed = new Set(scansByOccurrence.keys());
  const occurrences = (generateOccurrences(inRange, from, to, app.config.businessTimezone, new Date(), completed) as ReportOccurrence[]).map((occurrence) => {
    const scan = scansByOccurrence.get(`${occurrence.schedule_id}:${occurrence.occurrence_date}`);
    return scan ? { ...occurrence, scanned_at: scan.scanned_at } : occurrence;
  });
  const roomIds = [...new Set(occurrences.map((item) => item.room_id))];
  const staffIds = [...new Set(occurrences.map((item) => item.assigned_to).filter((id): id is string => Boolean(id)))];
  const [{ data: rooms, error: roomError }, { data: staff, error: staffError }] = await Promise.all([
    roomIds.length ? app.supabase.from('rooms').select('id,name,floor,is_active').in('id', roomIds) : { data: [], error: null },
    staffIds.length ? app.supabase.from('profiles').select('id,name,email').in('id', staffIds) : { data: [], error: null },
  ]);
  if (roomError || staffError) throw new ApiError(502, 'Bad Gateway', 'Room or staff reporting details could not be loaded.');
  const roomMap = new Map((rooms ?? []).map((room) => [room.id, room]));
  const staffMap = new Map((staff ?? []).map((person) => [person.id, person]));
  return occurrences.filter((occurrence) => roomMap.get(occurrence.room_id)?.is_active).map((occurrence) => {
    const room = roomMap.get(occurrence.room_id)!;
    const employee = occurrence.assigned_to ? staffMap.get(occurrence.assigned_to) : undefined;
    return { ...occurrence, room: { name: room.name, floor: room.floor }, ...(employee ? { employee } : {}) };
  });
}
function csvDateSpan(query: z.infer<typeof overdueQuery>, app: FastifyInstance): { from: string; to: string } {
  const today = localDateString(new Date(), app.config.businessTimezone);
  let from = query.date ?? query.from ?? addLocalDays(today, -6);
  let to = query.date ?? query.to ?? today;
  if (query.from && !query.date) from = query.from;
  if (query.to && !query.date) to = query.to;
  if (from > to) throw new ApiError(400, 'Bad Request', 'The start date must not be after the end date.');
  if (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`) > 366 * 86400000) throw new ApiError(400, 'Bad Request', 'The reporting period cannot exceed 366 days.');
  return { from, to };
}
async function verifyAudit(app: FastifyInstance): Promise<{ valid: boolean; verified_count: number; verified_at: string; first_invalid_id?: string | null; reason?: string | null }> {
  const { data, error } = await app.supabase.rpc('verify_audit_chain');
  if (error || !data || typeof data !== 'object') throw new ApiError(502, 'Bad Gateway', 'Audit-chain verification is unavailable.');
  return data as { valid: boolean; verified_count: number; verified_at: string; first_invalid_id?: string | null; reason?: string | null };
}

export async function adminRoutes(app: FastifyInstance): Promise<void> {
  app.get('/reports/overdue', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const query = parseInput(overdueQuery, request.query);
    const span = csvDateSpan(query, app);
    const items = (await loadOccurrences(app, span.from, span.to)).filter((item) =>
      (!query.room_id || item.room_id === query.room_id) && (!query.employee_id || item.assigned_to === query.employee_id)
      && (!query.floor || item.room?.floor === query.floor) && (!query.status || item.status === query.status)
      && (query.status || item.status === 'overdue' || item.status === 'missed'));
    return { period: span, items, totals: { overdue: items.filter((item) => item.status === 'overdue').length, missed: items.filter((item) => item.status === 'missed').length, total: items.length } };
  });

  app.get('/dashboard/stats', { preHandler: [app.authenticate, app.requireAdmin] }, async () => {
    const today = localDateString(new Date(), app.config.businessTimezone);
    const start = addLocalDays(today, -6);
    const occurrences = await loadOccurrences(app, start, today);
    const todayOccurrences = occurrences.filter((item) => item.occurrence_date === today);
    const activeStaff = new Set(todayOccurrences.map((item) => item.assigned_to).filter((id): id is string => Boolean(id)));
    const { count: activeRoomCount, error: roomError } = await app.supabase.from('rooms').select('id', { count: 'exact', head: true }).eq('is_active', true);
    if (roomError) throw new ApiError(502, 'Bad Gateway', 'Dashboard room metrics are unavailable.');
    const floorMap = new Map<string, { floor: string; total: number; done: number; overdue: number; due: number }>();
    for (const occurrence of todayOccurrences) {
      const floor = occurrence.room?.floor ?? 'Unassigned';
      const value = floorMap.get(floor) ?? { floor, total: 0, done: 0, overdue: 0, due: 0 };
      value.total += 1;
      if (occurrence.status === 'done') value.done += 1;
      if (occurrence.status === 'overdue') value.overdue += 1;
      if (occurrence.status === 'due') value.due += 1;
      floorMap.set(floor, value);
    }
    const byDay = Array.from({ length: 7 }, (_, offset) => {
      const day = addLocalDays(start, offset);
      const dayRows = occurrences.filter((occurrence) => occurrence.occurrence_date === day);
      return { date: day, completed: dayRows.filter((item) => item.status === 'done').length, overdue: dayRows.filter((item) => item.status === 'overdue' || item.status === 'missed').length, assigned: dayRows.length };
    });
    const recentStart = localDateTimeToUtc(start, '00:00', app.config.businessTimezone).toISOString();
    const { data: recentScans, error: recentError } = await app.supabase.from('scans').select('id,scanned_at,occurrence_date,checklist,photo_url,rooms(name,floor),profiles!scans_user_id_fkey(name,email)').gte('scanned_at', recentStart).order('scanned_at', { ascending: false }).limit(8);
    if (recentError) throw new ApiError(502, 'Bad Gateway', 'Recent cleaning activity is unavailable.');
    const { count: staffCount, error: staffError } = await app.supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'staff');
    if (staffError) throw new ApiError(502, 'Bad Gateway', 'Staff metrics are unavailable.');
    const completedToday = todayOccurrences.filter((item) => item.status === 'done').length;
    const onTimeToday = todayOccurrences.filter((item) => item.status === 'done' && item.scanned_at && new Date(item.scanned_at).getTime() <= new Date(item.ends_at).getTime()).length;
    const overdueToday = todayOccurrences.filter((item) => item.status === 'overdue').length;
    const total = todayOccurrences.length;
    return {
      date: today,
      kpis: { completed_today: completedToday, overdue_today: overdueToday, missed_today: 0, staff_on_duty: activeStaff.size, active_rooms: activeRoomCount ?? 0, active_staff: staffCount ?? 0, assigned_today: total, remaining_today: Math.max(total - completedToday, 0), completion_rate: total ? Math.round((completedToday / total) * 100) : 0, on_time_rate: completedToday ? Math.round((onTimeToday / completedToday) * 100) : 0 },
      activity: byDay,
      floors: [...floorMap.values()].sort((a, b) => a.floor.localeCompare(b.floor)),
      recent: recentScans ?? [],
      overdue: todayOccurrences.filter((item) => item.status === 'overdue').slice(0, 8),
    };
  });

  app.get('/reports/proof', { preHandler: [app.authenticate, app.requireAdmin] }, async (request, reply) => {
    const query = parseInput(exportQuery, request.query);
    if (query.from > query.to) throw new ApiError(400, 'Bad Request', 'The start date must not be after the end date.');
    if (Date.parse(`${query.to}T00:00:00Z`) - Date.parse(`${query.from}T00:00:00Z`) > 366 * 86400000) throw new ApiError(400, 'Bad Request', 'The reporting period cannot exceed 366 days.');
    const fromInstant = localDateTimeToUtc(query.from, '00:00', app.config.businessTimezone).toISOString();
    const toInstant = localDateTimeToUtc(addLocalDays(query.to, 1), '00:00', app.config.businessTimezone).toISOString();
    const { data: room, error: roomError } = await app.supabase.from('rooms').select('id,name,floor').eq('id', query.room_id).maybeSingle();
    if (roomError) throw new ApiError(502, 'Bad Gateway', 'Room details could not be loaded.');
    if (!room) notFound('Room not found.');
    const { data: scans, error } = await app.supabase.from('scans').select('id,scanned_at,synced_at,occurrence_date,checklist,photo_url,user_id,profiles!scans_user_id_fkey(name,email)').eq('room_id', query.room_id).gte('scanned_at', fromInstant).lt('scanned_at', toInstant).order('scanned_at', { ascending: true });
    if (error) throw new ApiError(502, 'Bad Gateway', 'Proof records could not be loaded.');
    const scanIds = (scans ?? []).map((scan) => scan.id);
    const { data: auditEvents } = scanIds.length ? await app.supabase.from('audit_log').select('scan_id,action').in('scan_id', scanIds) : { data: [] };
    const confirmed = new Set((auditEvents ?? []).filter((event) => event.action === 'scan.confirmed').map((event) => event.scan_id));
    const rows: ProofExportRow[] = (scans ?? []).map((scan) => {
      const profile = Array.isArray(scan.profiles) ? scan.profiles[0] : scan.profiles;
      return { id: scan.id, room_name: room.name, floor: room.floor, employee_name: profile?.name ?? 'Unknown employee', employee_email: profile?.email ?? '', scanned_at: scan.scanned_at, synced_at: scan.synced_at, occurrence_date: scan.occurrence_date, checklist: scan.checklist ?? {}, photo_url: scan.photo_url, audit_status: confirmed.has(scan.id) ? 'Confirmed event present' : 'No confirmation event found' };
    });
    const safeRoom = room.name.replace(/[^a-z0-9_-]+/gi, '-').slice(0, 50) || 'room';
    if (query.format === 'csv') {
      const csv = createProofCsv(rows);
      reply.header('Content-Type', 'text/csv; charset=utf-8').header('Content-Disposition', `attachment; filename="proof-${safeRoom}-${query.from}-${query.to}.csv"`);
      return reply.send(csv);
    }
    let auditVerified = false;
    try { auditVerified = (await verifyAudit(app)).valid; } catch { auditVerified = false; }
    const pdf = await createProofPdf(rows, { name: room.name, floor: room.floor }, { from: query.from, to: query.to }, new Date(), auditVerified);
    reply.header('Content-Type', 'application/pdf').header('Content-Disposition', `attachment; filename="proof-${safeRoom}-${query.from}-${query.to}.pdf"`);
    return reply.send(pdf);
  });

  app.get('/audit/verify', { preHandler: [app.authenticate, app.requireAdmin] }, async () => verifyAudit(app));
  app.get('/audit', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const query = parseInput(auditQuery, request.query);
    const { data, error, count } = await app.supabase.from('audit_log').select('id,sequence,scan_id,actor_id,action,created_at,prev_hash,hash,profiles!audit_log_actor_id_fkey(name,email),scans(room_id,rooms(name,floor))', { count: 'exact' }).order('sequence', { ascending: false }).range((query.page - 1) * query.limit, query.page * query.limit - 1);
    if (error) throw new ApiError(502, 'Bad Gateway', 'Audit events could not be loaded.');
    return { items: data ?? [], page: query.page, limit: query.limit, total: count ?? 0, pages: Math.ceil((count ?? 0) / query.limit) };
  });

  app.get('/settings', { preHandler: [app.authenticate, app.requireAdmin] }, async () => ({
    business_timezone: app.config.businessTimezone,
    max_upload_bytes: app.config.maxUploadBytes,
    proof_bucket: 'cleaning-proof (private)',
    photo_access: 'Owner-validated API uploads and 60-second signed URLs',
    audit_chain: 'SHA-256 chain with transactional serialized writes',
  }));

  app.post('/notifications/push-token', { preHandler: app.authenticate, config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (request, reply) => {
    const user = currentUser(request);
    if (user.role !== 'staff') throw new ApiError(403, 'Forbidden', 'Only cleaning staff can register an overdue-alert device.');
    const input = parseInput(pushTokenSchema, request.body);
    const { data: currentToken, error: tokenError } = await app.supabase.from('push_tokens').select('user_id,device_id').eq('expo_push_token', input.expo_push_token).maybeSingle();
    if (tokenError) throw new ApiError(502, 'Bad Gateway', 'The device token could not be checked.');
    if (currentToken && currentToken.user_id !== user.id && (!input.device_id || currentToken.device_id !== input.device_id)) conflict('This device token is already registered to another account.');
    if (input.device_id) {
      // A token may rotate while the installation ID stays stable; keep at most one token per app install.
      const { error: staleTokenError } = await app.supabase.from('push_tokens').delete().eq('device_id', input.device_id).neq('expo_push_token', input.expo_push_token);
      if (staleTokenError) throw new ApiError(502, 'Bad Gateway', 'Old device tokens could not be replaced.');
    }
    const { data, error } = await app.supabase.from('push_tokens').upsert({ user_id: user.id, expo_push_token: input.expo_push_token, device_id: input.device_id ?? null }, { onConflict: 'expo_push_token' }).select('id,user_id,expo_push_token,created_at,updated_at').single();
    if (error || !data) throw new ApiError(502, 'Bad Gateway', 'The device notification token could not be registered.');
    return reply.status(201).send({ token: data });
  });
  app.delete('/notifications/push-token', { preHandler: app.authenticate }, async (request, reply) => {
    const user = currentUser(request);
    const input = parseInput(z.object({ expo_push_token: pushTokenSchema.shape.expo_push_token }).strict(), request.body);
    const { error } = await app.supabase.from('push_tokens').delete().eq('user_id', user.id).eq('expo_push_token', input.expo_push_token);
    if (error) throw new ApiError(502, 'Bad Gateway', 'The device notification token could not be removed.');
    return reply.status(204).send();
  });
}
