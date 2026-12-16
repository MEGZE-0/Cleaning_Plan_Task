export const EXPO_PUSH_ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const MAX_MESSAGES_PER_REQUEST = 100;
const DEFAULT_TIMEOUT_MS = 10_000;

export interface ExpoPushMessage {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  sound: 'default';
  priority: 'high';
  ttl: number;
  channelId: string;
}

export type ExpoPushTicket =
  | { token: string; status: 'ok'; id?: string }
  | { token: string; status: 'error'; message: string; code?: string };

export interface ExpoPushOptions {
  accessToken?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

function failed(token: string, message: string, code?: string): ExpoPushTicket {
  return { token, status: 'error', message, ...(code ? { code } : {}) };
}

function parseTicket(token: string, value: unknown): ExpoPushTicket {
  if (!value || typeof value !== 'object') return failed(token, 'Expo returned an invalid push ticket.');
  const ticket = value as { status?: unknown; id?: unknown; message?: unknown; details?: { error?: unknown } };
  if (ticket.status === 'ok') return { token, status: 'ok', ...(typeof ticket.id === 'string' ? { id: ticket.id } : {}) };
  const code = typeof ticket.details?.error === 'string' ? ticket.details.error : undefined;
  const message = typeof ticket.message === 'string' ? ticket.message.slice(0, 300) : 'Expo rejected this push notification.';
  return failed(token, message, code);
}

/** Send Expo Push messages in bounded batches; one failed request becomes retryable outcomes, not a lost batch. */
export async function sendExpoPushMessages(
  messages: ExpoPushMessage[],
  options: ExpoPushOptions = {},
): Promise<ExpoPushTicket[]> {
  if (messages.length === 0) return [];
  const fetcher = options.fetcher ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const results: ExpoPushTicket[] = [];

  for (let offset = 0; offset < messages.length; offset += MAX_MESSAGES_PER_REQUEST) {
    const batch = messages.slice(offset, offset + MAX_MESSAGES_PER_REQUEST);
    const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json' };
    if (options.accessToken) headers.Authorization = `Bearer ${options.accessToken}`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetcher(EXPO_PUSH_ENDPOINT, {
        method: 'POST',
        headers,
        body: JSON.stringify(batch),
        signal: controller.signal,
      });
      if (!response.ok) {
        const reason = `Expo Push API returned HTTP ${response.status}.`;
        results.push(...batch.map((message) => failed(message.to, reason)));
        continue;
      }
      const payload = await response.json() as { data?: unknown };
      const tickets = Array.isArray(payload?.data) ? payload.data : [payload?.data];
      for (let index = 0; index < batch.length; index += 1) {
        results.push(parseTicket(batch[index]!.to, tickets[index]));
      }
    } catch (error) {
      const reason = error instanceof Error && error.name === 'AbortError'
        ? 'Expo Push API request timed out.'
        : 'Expo Push API could not be reached.';
      results.push(...batch.map((message) => failed(message.to, reason)));
    } finally {
      clearTimeout(timeout);
    }
  }

  return results;
}
