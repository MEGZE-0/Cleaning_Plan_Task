import type { FastifyInstance } from 'fastify';
import type { AppConfig } from '../config/env.js';
import type { ScheduleLike } from '../types/domain.js';
import { addLocalDays, generateOccurrences, localDateString } from './scheduling.js';
import { sendExpoPushMessages, type ExpoPushMessage, type ExpoPushTicket } from './expoPush.js';

const CLAIM_BATCH_SIZE = 500;
const CLAIM_LEASE_SECONDS = 300;
const RECENT_OCCURRENCE_DAYS = 1;
const EXPO_CHANNEL_ID = 'overdue-alerts';

export interface OverdueNotificationCandidate {
  schedule_id: string;
  room_id: string;
  user_id: string;
  occurrence_date: string;
  room_name: string;
  window_end: string;
}

interface ScheduleRow extends ScheduleLike {
  schedule_id?: string;
  valid_from?: string;
  valid_until?: string | null;
}
interface NotificationScan { schedule_id: string; occurrence_date: string; }
interface NotificationRoom { id: string; name: string; is_active: boolean; }
interface DeliveryRow {
  id: string;
  schedule_id: string;
  room_id: string;
  user_id: string;
  occurrence_date: string;
  attempt_count: number;
}
interface PushTokenRow { user_id: string; expo_push_token: string; }

export function findOverdueNotificationCandidates(
  schedules: ScheduleLike[],
  scans: NotificationScan[],
  rooms: NotificationRoom[],
  fromDate: string,
  toDate: string,
  timeZone: string,
  now: Date,
): OverdueNotificationCandidate[] {
  const completed = new Set(scans.map((scan) => `${scan.schedule_id}:${scan.occurrence_date}`));
  const activeRooms = new Map(rooms.filter((room) => room.is_active).map((room) => [room.id, room]));
  const seen = new Set<string>();
  return generateOccurrences(schedules, fromDate, toDate, timeZone, now, completed)
    .filter((occurrence) => occurrence.status === 'overdue' || occurrence.status === 'missed')
    .filter((occurrence) => new Date(occurrence.ends_at).getTime() <= now.getTime())
    .flatMap((occurrence) => {
      if (!occurrence.assigned_to) return [];
      const room = activeRooms.get(occurrence.room_id);
      if (!room) return [];
      const key = `${occurrence.schedule_id}:${occurrence.occurrence_date}:${occurrence.assigned_to}`;
      if (seen.has(key)) return [];
      seen.add(key);
      return [{
        schedule_id: occurrence.schedule_id,
        room_id: occurrence.room_id,
        user_id: occurrence.assigned_to,
        occurrence_date: occurrence.occurrence_date,
        room_name: room.name,
        window_end: occurrence.window_end,
      }];
    });
}

export function overdueRetryDelaySeconds(attemptCount: number): number {
  const exponent = Math.min(Math.max(Math.floor(attemptCount) - 1, 0), 7);
  return Math.min(3600, 30 * (2 ** exponent));
}

function candidateKey(scheduleId: string, occurrenceDate: string, userId: string): string {
  return `${scheduleId}:${occurrenceDate}:${userId}`;
}

function expoMessage(candidate: OverdueNotificationCandidate, token: string): ExpoPushMessage {
  return {
    to: token,
    title: 'Cleaning is overdue',
    body: `${candidate.room_name} is past its ${candidate.window_end.slice(0, 5)} cleaning window.`,
    data: {
      type: 'overdue_cleaning',
      roomId: candidate.room_id,
      scheduleId: candidate.schedule_id,
      occurrenceDate: candidate.occurrence_date,
    },
    sound: 'default',
    priority: 'high',
    ttl: 86_400,
    channelId: EXPO_CHANNEL_ID,
  };
}

async function updateDelivery(
  app: FastifyInstance,
  id: string,
  values: Record<string, unknown>,
): Promise<void> {
  const { error } = await app.supabase.from('overdue_notification_deliveries').update(values).eq('id', id).eq('status', 'sending');
  if (error) throw new Error(`Could not update overdue notification delivery ${id}: ${error.message}`);
}

function ticketSummary(tickets: ExpoPushTicket[]): string {
  const reasons = [...new Set(tickets.filter((ticket) => ticket.status === 'error').map((ticket) => {
    const code = ticket.code ? ` ${ticket.code}` : '';
    return `${ticket.message}${code}`;
  }))];
  return reasons.join('; ').slice(0, 500) || 'Expo did not accept the notification.';
}

async function sendClaimedDeliveries(app: FastifyInstance, claimed: DeliveryRow[], candidates: Map<string, OverdueNotificationCandidate>, config: AppConfig): Promise<{ sent: number; retry: number }> {
  if (!claimed.length) return { sent: 0, retry: 0 };
  const userIds = [...new Set(claimed.map((row) => row.user_id))];
  const { data: tokenRows, error: tokenError } = await app.supabase.from('push_tokens').select('user_id,expo_push_token').in('user_id', userIds);
  if (tokenError) throw new Error(`Could not load Expo push tokens: ${tokenError.message}`);
  const tokensByUser = new Map<string, string[]>();
  for (const row of (tokenRows ?? []) as PushTokenRow[]) {
    const entries = tokensByUser.get(row.user_id) ?? [];
    entries.push(row.expo_push_token);
    tokensByUser.set(row.user_id, entries);
  }

  const messageRows: Array<{ delivery: DeliveryRow; message: ExpoPushMessage }> = [];
  const noTokenRows: DeliveryRow[] = [];
  for (const delivery of claimed) {
    const tokens = tokensByUser.get(delivery.user_id) ?? [];
    const candidate = candidates.get(candidateKey(delivery.schedule_id, delivery.occurrence_date, delivery.user_id));
    if (!candidate || tokens.length === 0) { noTokenRows.push(delivery); continue; }
    for (const token of tokens) messageRows.push({ delivery, message: expoMessage(candidate, token) });
  }

  const delay = new Date(Date.now() + 60_000).toISOString();
  if (noTokenRows.length) {
    await Promise.all(noTokenRows.map((row) => updateDelivery(app, row.id, {
      status: 'retry', available_at: delay, lease_expires_at: null, last_error: 'No registered device token was available.',
    })));
  }

  const options = config.expoPushAccessToken ? { accessToken: config.expoPushAccessToken } : {};
  const tickets = await sendExpoPushMessages(messageRows.map((row) => row.message), options);
  const ticketsByDelivery = new Map<string, ExpoPushTicket[]>();
  tickets.forEach((ticket, index) => {
    const deliveryId = messageRows[index]?.delivery.id;
    if (!deliveryId) return;
    const entries = ticketsByDelivery.get(deliveryId) ?? [];
    entries.push(ticket);
    ticketsByDelivery.set(deliveryId, entries);
  });

  const invalidTokens = [...new Set(tickets.filter((ticket) => ticket.status === 'error' && ticket.code === 'DeviceNotRegistered').map((ticket) => ticket.token))];
  if (invalidTokens.length) {
    const { error } = await app.supabase.from('push_tokens').delete().in('expo_push_token', invalidTokens);
    if (error) app.log.warn({ code: error.code }, 'Could not remove unregistered Expo push tokens');
  }

  let sent = 0;
  let retry = 0;
  await Promise.all(claimed.filter((row) => !noTokenRows.includes(row)).map(async (row) => {
    const outcome = ticketsByDelivery.get(row.id) ?? [];
    const accepted = outcome.some((ticket) => ticket.status === 'ok');
    if (accepted) {
      await updateDelivery(app, row.id, { status: 'sent', sent_at: new Date().toISOString(), lease_expires_at: null, last_error: null });
      sent += 1;
      return;
    }
    const waitSeconds = overdueRetryDelaySeconds(row.attempt_count);
    await updateDelivery(app, row.id, {
      status: 'retry',
      available_at: new Date(Date.now() + waitSeconds * 1000).toISOString(),
      lease_expires_at: null,
      last_error: ticketSummary(outcome),
    });
    retry += 1;
  }));
  return { sent, retry: retry + noTokenRows.length };
}

export async function processOverdueNotifications(app: FastifyInstance, config: AppConfig, now = new Date()): Promise<{ candidates: number; claimed: number; sent: number; retry: number }> {
  const toDate = localDateString(now, config.businessTimezone);
  const fromDate = addLocalDays(toDate, -RECENT_OCCURRENCE_DAYS);
  const { data: revisionRows, error: revisionError } = await app.supabase.from('cleaning_schedule_revisions')
    .select('schedule_id,room_id,assigned_to,frequency,days_of_week,window_start,window_end,is_active,valid_from,valid_until')
    .eq('is_active', true).lte('valid_from', toDate).or(`valid_until.is.null,valid_until.gte.${fromDate}`);
  if (revisionError) throw new Error(`Could not load active schedule revisions for overdue alerts: ${revisionError.message}`);
  if (!revisionRows?.length) return { candidates: 0, claimed: 0, sent: 0, retry: 0 };

  const scheduleRows = (revisionRows as unknown as ScheduleRow[]).map((row) => ({
    ...row,
    id: row.schedule_id ?? row.id,
    effective_from: row.valid_from ?? row.effective_from,
    effective_until: row.valid_until ?? row.effective_until ?? null,
  })) as ScheduleLike[];
  const scheduleIds = [...new Set(scheduleRows.map((row) => row.id))];
  const roomIds = [...new Set(scheduleRows.map((row) => row.room_id))];
  const [{ data: scans, error: scanError }, { data: rooms, error: roomError }] = await Promise.all([
    app.supabase.from('scans').select('schedule_id,occurrence_date').in('schedule_id', scheduleIds).gte('occurrence_date', fromDate).lte('occurrence_date', toDate),
    app.supabase.from('rooms').select('id,name,is_active').in('id', roomIds).eq('is_active', true),
  ]);
  if (scanError || roomError) throw new Error(`Could not load room completion state for overdue alerts: ${scanError?.message ?? roomError?.message ?? 'unknown database error'}`);
  const candidates = findOverdueNotificationCandidates(
    scheduleRows,
    (scans ?? []) as NotificationScan[],
    (rooms ?? []) as NotificationRoom[],
    fromDate,
    toDate,
    config.businessTimezone,
    now,
  );
  if (!candidates.length) return { candidates: 0, claimed: 0, sent: 0, retry: 0 };

  const candidateMap = new Map(candidates.map((candidate) => [candidateKey(candidate.schedule_id, candidate.occurrence_date, candidate.user_id), candidate]));
  const claimed: DeliveryRow[] = [];
  for (let offset = 0; offset < candidates.length; offset += CLAIM_BATCH_SIZE) {
    const batch = candidates.slice(offset, offset + CLAIM_BATCH_SIZE).map(({ schedule_id, room_id, user_id, occurrence_date }) => ({ schedule_id, room_id, user_id, occurrence_date }));
    const { data, error } = await app.supabase.rpc('claim_overdue_notification_deliveries', { p_candidates: batch, p_lease_seconds: CLAIM_LEASE_SECONDS });
    if (error) throw new Error(`Could not claim overdue notification deliveries: ${error.message}`);
    claimed.push(...((data ?? []) as DeliveryRow[]));
  }

  const delivery = await sendClaimedDeliveries(app, claimed, candidateMap, config);
  return { candidates: candidates.length, claimed: claimed.length, ...delivery };
}

export function startOverdueNotificationWorker(app: FastifyInstance, config: AppConfig): () => void {
  let running = false;
  let stopped = false;
  const run = async () => {
    if (running || stopped) return;
    running = true;
    try {
      const result = await processOverdueNotifications(app, config);
      if (result.claimed || result.retry) app.log.info(result, 'Processed overdue push notifications');
    } catch (error) {
      app.log.error({ err: error }, 'Overdue notification worker failed; pending deliveries remain retryable');
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(() => { void run(); }, config.overdueNotificationIntervalMs);
  timer.unref();
  return () => { stopped = true; clearInterval(timer); };
}
