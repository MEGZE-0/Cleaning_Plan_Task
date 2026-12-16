import { randomBytes } from 'node:crypto';
export function createQrToken(): string { return randomBytes(32).toString('base64url'); }
