import { describe, expect, it, vi } from 'vitest';
import { EXPO_PUSH_ENDPOINT, sendExpoPushMessages, type ExpoPushMessage } from './expoPush.js';

function messages(count: number): ExpoPushMessage[] {
  return Array.from({ length: count }, (_, index) => ({
    to: `ExpoPushToken[device-${index}]`,
    title: 'Cleaning is overdue',
    body: 'Room A is past its cleaning window.',
    data: { type: 'overdue_cleaning', roomId: 'room-a', occurrenceDate: '2026-12-16' },
    sound: 'default',
    priority: 'high',
    ttl: 86_400,
    channelId: 'overdue-alerts',
  }));
}

describe('Expo Push API client', () => {
  it('chunks requests at 100 messages and keeps ticket results aligned with tokens', async () => {
    const fetcher = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body)) as ExpoPushMessage[];
      return new Response(JSON.stringify({ data: body.map((message, index) => index === 1
        ? { status: 'error', message: 'Device is not registered', details: { error: 'DeviceNotRegistered' } }
        : { status: 'ok', id: `ticket-${message.to}` }) }), { status: 200 });
    });
    const result = await sendExpoPushMessages(messages(205), { accessToken: 'expo-access-token', fetcher });
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(fetcher.mock.calls.map((call) => JSON.parse(String(call[1]?.body)).length)).toEqual([100, 100, 5]);
    expect(fetcher.mock.calls[0]?.[0]).toBe(EXPO_PUSH_ENDPOINT);
    expect(new Headers(fetcher.mock.calls[0]?.[1]?.headers).get('Authorization')).toBe('Bearer expo-access-token');
    expect(result).toHaveLength(205);
    expect(result[0]).toMatchObject({ status: 'ok', token: 'ExpoPushToken[device-0]' });
    expect(result[1]).toMatchObject({ status: 'error', code: 'DeviceNotRegistered' });
    expect(result[204]).toMatchObject({ status: 'ok', token: 'ExpoPushToken[device-204]' });
  });

  it('turns HTTP and network failures into retryable per-token errors', async () => {
    const httpFailure = vi.fn(async () => new Response('unavailable', { status: 503 }));
    const first = await sendExpoPushMessages(messages(2), { fetcher: httpFailure });
    expect(first).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'error', message: 'Expo Push API returned HTTP 503.' }),
    ]));

    const networkFailure = vi.fn(async () => { throw new TypeError('connection refused'); });
    const second = await sendExpoPushMessages(messages(1), { fetcher: networkFailure });
    expect(second[0]).toMatchObject({ status: 'error', message: 'Expo Push API could not be reached.' });
  });

  it('marks a provider-declared unregistered device so the caller can prune it', async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ data: [{ status: 'error', message: 'Not registered', details: { error: 'DeviceNotRegistered' } }] }), { status: 200 }));
    const result = await sendExpoPushMessages(messages(1), { fetcher });
    expect(result[0]).toMatchObject({ status: 'error', code: 'DeviceNotRegistered' });
  });
});
