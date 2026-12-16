import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createQrToken } from '../services/qr.js';
import { schedulesOverlap } from '../services/scheduleConflict.js';
import { addLocalDays, buildOccurrence, localDateString } from '../services/scheduling.js';
import { ApiError, conflict, notFound } from '../utils/errors.js';
import { parseInput } from '../utils/validation.js';
import { currentUser } from './shared.js';

const uuid = z.string().uuid();
const roomParams = z.object({ id: uuid }).strict();
const scheduleParams = z.object({ id: uuid }).strict();
const createRoomSchema = z.object({ name: z.string().trim().min(1).max(100), floor: z.string().trim().min(1).max(40) }).strict();
const patchRoomSchema = z.object({ name: z.string().trim().min(1).max(100).optional(), floor: z.string().trim().min(1).max(40).optional(), is_active: z.boolean().optional(), regenerate_qr: z.boolean().optional() }).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
const scheduleFields = {
  assigned_to: uuid,
  frequency: z.enum(['daily', 'weekly']),
  days_of_week: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  window_start: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  window_end: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
};
const weekdayList = z.array(z.number().int().min(1).max(7)).min(1).max(7).refine((days) => new Set(days).size === days.length, 'Weekdays must not repeat');
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => { const parsed = new Date(`${value}T00:00:00Z`); return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value; }, 'Expected a valid calendar date');
const createScheduleSchema = z.object({ ...scheduleFields, days_of_week: weekdayList.optional() }).strict().refine((value) => value.frequency === 'daily' || (value.days_of_week?.length ?? 0) > 0, 'Weekly schedules require at least one weekday');
const patchScheduleSchema = z.object({
  assigned_to: uuid.optional(), frequency: z.enum(['daily', 'weekly']).optional(), days_of_week: weekdayList.optional(),
  window_start: scheduleFields.window_start.optional(), window_end: scheduleFields.window_end.optional(), is_active: z.boolean().optional(), effective_from: dateOnly.optional(),
}).strict().refine((value) => Object.keys(value).length > 0, 'At least one field is required');
const listSchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50), search: z.string().max(100).optional(), floor: z.string().max(40).optional(), active: z.enum(['true', 'false']).optional() }).strict();

export async function roomRoutes(app: FastifyInstance): Promise<void> {
  app.get('/rooms/my', { preHandler: app.authenticate }, async (request) => {
    const user = currentUser(request);
    const today = localDateString(new Date(), app.config.businessTimezone);
    const { data: revisions, error: revisionError } = await app.supabase.from('cleaning_schedule_revisions')
      .select('schedule_id,room_id,assigned_to,frequency,days_of_week,window_start,window_end,is_active,valid_from,valid_until')
      .eq('assigned_to', user.id).eq('is_active', true).lte('valid_from', today).or(`valid_until.is.null,valid_until.gte.${today}`);
    if (revisionError) throw new ApiError(502, 'Bad Gateway', 'Assigned cleaning schedules could not be loaded.');
    const schedules = (revisions ?? []).map((revision) => ({ ...revision, id: revision.schedule_id, effective_from: revision.valid_from, effective_until: revision.valid_until })) as Array<{ id: string; room_id: string; assigned_to: string; frequency: 'daily' | 'weekly'; days_of_week: number[]; window_start: string; window_end: string; is_active: boolean; effective_from: string; effective_until: string | null }>;
    const occurrences = schedules.map((schedule) => buildOccurrence(schedule, today, app.config.businessTimezone)).filter((item) => item !== null);
    const roomIds = [...new Set(occurrences.map((item) => item.room_id))];
    if (!roomIds.length) return { date: today, rooms: [], summary: { total: 0, done: 0, due: 0, overdue: 0 } };
    const [{ data: rooms, error: roomError }, { data: scans, error: scanError }] = await Promise.all([
      app.supabase.from('rooms').select('id,name,floor,qr_token,is_active').in('id', roomIds).eq('is_active', true),
      app.supabase.from('scans').select('schedule_id,occurrence_date,scanned_at,synced_at').in('schedule_id', [...new Set(schedules.map((schedule) => schedule.id))]).eq('occurrence_date', today),
    ]);
    if (roomError || scanError) throw new ApiError(502, 'Bad Gateway', 'Room status could not be loaded.');
    const roomMap = new Map((rooms ?? []).map((room) => [room.id, room]));
    const doneKeys = new Set((scans ?? []).map((scan) => `${scan.schedule_id}:${scan.occurrence_date}`));
    const now = new Date();
    const cards = occurrences.flatMap((occurrence) => {
      const room = roomMap.get(occurrence.room_id);
      if (!room) return [];
      const done = doneKeys.has(`${occurrence.schedule_id}:${today}`);
      const status = done ? 'done' : now.getTime() > new Date(occurrence.ends_at).getTime() ? 'overdue' : 'due';
      return [{ ...room, schedule_id: occurrence.schedule_id, occurrence_date: today, window_start: occurrence.window_start, window_end: occurrence.window_end, starts_at: occurrence.starts_at, ends_at: occurrence.ends_at, status, synced_at: scans?.find((scan) => scan.schedule_id === occurrence.schedule_id)?.synced_at ?? null }];
    });
    return { date: today, rooms: cards, summary: { total: cards.length, done: cards.filter((room) => room.status === 'done').length, due: cards.filter((room) => room.status === 'due').length, overdue: cards.filter((room) => room.status === 'overdue').length } };
  });

  app.get('/rooms', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const query = parseInput(listSchema, request.query);
    let builder = app.supabase.from('rooms').select('*', { count: 'exact' });
    if (query.search) builder = builder.ilike('name', `%${query.search.replaceAll('%', '\\%').replaceAll('_', '\\_')}%`);
    if (query.floor) builder = builder.eq('floor', query.floor);
    if (query.active) builder = builder.eq('is_active', query.active === 'true');
    const { data, error, count } = await builder.order('floor').order('name').range((query.page - 1) * query.limit, query.page * query.limit - 1);
    if (error) throw new ApiError(502, 'Bad Gateway', 'Rooms could not be loaded.');
    const roomIds = (data ?? []).map((room) => room.id);
    const { data: schedules } = roomIds.length ? await app.supabase.from('cleaning_schedules').select('id,room_id,assigned_to,frequency,days_of_week,window_start,window_end,is_active,profiles!cleaning_schedules_assigned_to_fkey(id,name,email)').in('room_id', roomIds) : { data: [] };
    return { items: (data ?? []).map((room) => ({ ...room, schedules: (schedules ?? []).filter((schedule) => schedule.room_id === room.id) })), page: query.page, limit: query.limit, total: count ?? 0 };
  });

  app.post('/rooms', { preHandler: [app.authenticate, app.requireAdmin] }, async (request, reply) => {
    const input = parseInput(createRoomSchema, request.body);
    const { data, error } = await app.supabase.from('rooms').insert({ ...input, qr_token: createQrToken() }).select('*').single();
    if (error?.code === '23505') conflict('A room with this name already exists on that floor.');
    if (error || !data) throw new ApiError(502, 'Bad Gateway', 'The room could not be created.');
    return reply.status(201).send({ room: data });
  });

  app.patch('/rooms/:id', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const { id } = parseInput(roomParams, request.params);
    const input = parseInput(patchRoomSchema, request.body);
    const update: Record<string, unknown> = {};
    if (input.name !== undefined) update.name = input.name;
    if (input.floor !== undefined) update.floor = input.floor;
    if (input.is_active !== undefined) update.is_active = input.is_active;
    if (input.regenerate_qr) update.qr_token = createQrToken();
    const { data, error } = await app.supabase.from('rooms').update(update).eq('id', id).select('*').maybeSingle();
    if (error?.code === '23505') conflict('A room with this name already exists on that floor.');
    if (error) throw new ApiError(502, 'Bad Gateway', 'The room could not be updated.');
    if (!data) notFound('Room not found.');
    return { room: data };
  });

  app.post('/rooms/:id/schedules', { preHandler: [app.authenticate, app.requireAdmin] }, async (request, reply) => {
    const { id: roomId } = parseInput(roomParams, request.params);
    const input = parseInput(createScheduleSchema, request.body);
    if (input.window_start === input.window_end) throw new ApiError(400, 'Bad Request', 'The cleaning time window must have a non-zero duration.');
    const { data: room, error: roomError } = await app.supabase.from('rooms').select('id,is_active').eq('id', roomId).maybeSingle();
    if (roomError) throw new ApiError(502, 'Bad Gateway', 'Room details could not be loaded.');
    if (!room) notFound('Room not found.');
    if (!room.is_active) throw new ApiError(409, 'Conflict', 'Schedules cannot be added to an inactive room.');
    const { data: staff, error: staffError } = await app.supabase.from('profiles').select('id,role').eq('id', input.assigned_to).maybeSingle();
    if (staffError) throw new ApiError(502, 'Bad Gateway', 'The assigned employee could not be checked.');
    if (!staff || staff.role !== 'staff') throw new ApiError(400, 'Bad Request', 'Schedules must be assigned to an existing cleaning employee.');
    const days = input.frequency === 'daily' ? [1, 2, 3, 4, 5, 6, 7] : input.days_of_week ?? [];
    const today = localDateString(new Date(), app.config.businessTimezone);
    const { data: activeSchedules, error: scheduleError } = await app.supabase.from('cleaning_schedule_revisions').select('assigned_to,frequency,days_of_week,window_start,window_end').eq('room_id', roomId).eq('assigned_to', input.assigned_to).eq('is_active', true).or(`valid_until.is.null,valid_until.gte.${today}`);
    if (scheduleError) throw new ApiError(502, 'Bad Gateway', 'Existing schedule assignments could not be checked.');
    if ((activeSchedules ?? []).some((other) => schedulesOverlap({ frequency: input.frequency, days_of_week: days, window_start: input.window_start, window_end: input.window_end }, { frequency: other.frequency, days_of_week: other.days_of_week, window_start: other.window_start, window_end: other.window_end }))) {
      throw new ApiError(409, 'Conflict', 'This employee already has an overlapping schedule for this room.');
    }
    const { data, error } = await app.supabase.from('cleaning_schedules').insert({ room_id: roomId, assigned_to: input.assigned_to, frequency: input.frequency, days_of_week: days, window_start: input.window_start, window_end: input.window_end, effective_from: today }).select('*').single();
    if (error || !data) throw new ApiError(502, 'Bad Gateway', 'The cleaning schedule could not be created.');
    return reply.status(201).send({ schedule: data });
  });

  app.patch('/schedules/:id', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const { id } = parseInput(scheduleParams, request.params);
    const input = parseInput(patchScheduleSchema, request.body);
    const { data: existing, error: selectError } = await app.supabase.from('cleaning_schedules').select('*').eq('id', id).maybeSingle();
    if (selectError) throw new ApiError(502, 'Bad Gateway', 'The schedule could not be loaded.');
    if (!existing) notFound('Schedule not found.');
    const update: Record<string, unknown> = {};
    const futureEffectiveDate = addLocalDays(localDateString(new Date(), app.config.businessTimezone), 1);
    const fieldsChanged = ['assigned_to', 'frequency', 'days_of_week', 'window_start', 'window_end', 'is_active'].some((key) => (input as Record<string, unknown>)[key] !== undefined);
    if (input.assigned_to !== undefined) {
      const { data: staff, error: staffError } = await app.supabase.from('profiles').select('id,role').eq('id', input.assigned_to).maybeSingle();
      if (staffError) throw new ApiError(502, 'Bad Gateway', 'The assigned employee could not be checked.');
      if (!staff || staff.role !== 'staff') throw new ApiError(400, 'Bad Request', 'Schedules must be assigned to a cleaning employee.');
      update.assigned_to = input.assigned_to;
    }
    if (input.frequency !== undefined) update.frequency = input.frequency;
    if (input.days_of_week !== undefined) update.days_of_week = input.days_of_week;
    if (input.window_start !== undefined) update.window_start = input.window_start;
    if (input.window_end !== undefined) update.window_end = input.window_end;
    if (input.is_active !== undefined) update.is_active = input.is_active;
    if (input.effective_from !== undefined) update.effective_from = input.effective_from;
    else if (fieldsChanged) update.effective_from = futureEffectiveDate;
    const frequency = (update.frequency ?? existing.frequency) as 'daily' | 'weekly';
    const days = (update.days_of_week ?? existing.days_of_week) as number[];
    if (frequency === 'weekly' && (!days.length || days.some((day) => day < 1 || day > 7))) throw new ApiError(400, 'Bad Request', 'Weekly schedules require at least one ISO weekday between 1 and 7.');
    const start = (update.window_start ?? existing.window_start) as string;
    const end = (update.window_end ?? existing.window_end) as string;
    if (start === end) throw new ApiError(400, 'Bad Request', 'The cleaning time window must have a non-zero duration.');
    const effective = String(update.effective_from ?? futureEffectiveDate);
    const today = localDateString(new Date(), app.config.businessTimezone);
    if (effective < today) throw new ApiError(400, 'Bad Request', 'A schedule change cannot take effect in the past.');
    if ((update.is_active ?? existing.is_active) === true) {
      const { data: room, error: roomError } = await app.supabase.from('rooms').select('is_active').eq('id', existing.room_id).maybeSingle();
      if (roomError) throw new ApiError(502, 'Bad Gateway', 'Room details could not be loaded.');
      if (!room?.is_active) throw new ApiError(409, 'Conflict', 'Schedules cannot be activated for an inactive room.');
      const assignedTo = String(update.assigned_to ?? existing.assigned_to);
      const { data: others, error: scheduleError } = await app.supabase.from('cleaning_schedule_revisions').select('schedule_id,assigned_to,frequency,days_of_week,window_start,window_end,valid_from,valid_until').eq('room_id', existing.room_id).eq('assigned_to', assignedTo).eq('is_active', true).or(`valid_until.is.null,valid_until.gte.${effective}`);
      if (scheduleError) throw new ApiError(502, 'Bad Gateway', 'Existing schedule assignments could not be checked.');
      if ((others ?? []).some((other) => other.schedule_id !== id && schedulesOverlap({ frequency, days_of_week: days, window_start: start, window_end: end }, { frequency: other.frequency, days_of_week: other.days_of_week, window_start: other.window_start, window_end: other.window_end }))) {
        throw new ApiError(409, 'Conflict', 'This employee already has an overlapping schedule for this room.');
      }
    }
    const { data, error } = await app.supabase.from('cleaning_schedules').update(update).eq('id', id).select('*').single();
    if (error?.code === '23514') throw new ApiError(409, 'Conflict', 'The schedule change conflicts with an already recorded occurrence.');
    if (error) throw new ApiError(502, 'Bad Gateway', 'The schedule could not be updated.');
    return { schedule: data };
  });

  app.get('/rooms/:id/schedules', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const { id } = parseInput(roomParams, request.params);
    const { data, error } = await app.supabase.from('cleaning_schedules').select('*,profiles!cleaning_schedules_assigned_to_fkey(id,name,email)').eq('room_id', id).order('created_at', { ascending: false });
    if (error) throw new ApiError(502, 'Bad Gateway', 'Room schedules could not be loaded.');
    return { items: data ?? [] };
  });

  app.get('/staff', { preHandler: [app.authenticate, app.requireAdmin] }, async (request) => {
    const query = parseInput(z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(50), search: z.string().max(100).optional() }).strict(), request.query);
    let builder = app.supabase.from('profiles').select('id,name,email,role,created_at', { count: 'exact' }).eq('role', 'staff');
    if (query.search) builder = builder.ilike('name', `%${query.search.replaceAll('%', '').replaceAll('_', '\\_')}%`);
    const { data: staff, error, count } = await builder.order('name').range((query.page - 1) * query.limit, query.page * query.limit - 1);
    if (error) throw new ApiError(502, 'Bad Gateway', 'The staff directory could not be loaded.');
    const ids = (staff ?? []).map((person) => person.id);
    const [{ data: schedules }, { data: scans }] = await Promise.all([
      ids.length ? app.supabase.from('cleaning_schedules').select('assigned_to,room_id,is_active,rooms(name,floor)').in('assigned_to', ids) : { data: [] },
      ids.length ? app.supabase.from('scans').select('user_id,scanned_at').in('user_id', ids) : { data: [] },
    ]);
    return { items: (staff ?? []).map((person) => ({ ...person, assigned_rooms: (schedules ?? []).filter((schedule) => schedule.assigned_to === person.id && schedule.is_active).map((schedule) => schedule.rooms), active_schedule_count: (schedules ?? []).filter((schedule) => schedule.assigned_to === person.id && schedule.is_active).length, completed_scans: (scans ?? []).filter((scan) => scan.user_id === person.id).length })), page: query.page, limit: query.limit, total: count ?? 0 };
  });
}
