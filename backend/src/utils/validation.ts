import type { ZodType } from 'zod';
import { ApiError } from './errors.js';

export function parseInput<T>(schema: ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    const message = result.error.issues.map((issue) => `${issue.path.join('.') || 'request'}: ${issue.message}`).join('; ');
    throw new ApiError(400, 'Bad Request', message);
  }
  return result.data;
}
export function parseUuid(value: string): string {
  const result = parseInput((awaitlessUuidSchema), value);
  return result;
}
import { z } from 'zod';
const awaitlessUuidSchema = z.string().uuid();
export const pageSchema = z.object({ page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(20) }).strict();
export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');
