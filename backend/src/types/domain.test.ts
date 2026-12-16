import { describe, expect, it } from 'vitest';
import { createQrToken } from '../services/qr.js';
describe('room QR token generation', () => { it('generates unique URL-safe 256-bit tokens', () => { const first = createQrToken(); const second = createQrToken(); expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/); expect(second).not.toBe(first); }); });
