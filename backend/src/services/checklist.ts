import { z } from 'zod';
export const checklistSchema = z.record(z.string(), z.boolean()).default({});
export type Checklist = z.infer<typeof checklistSchema>;
export function normalizeChecklist(value: unknown): Checklist { return checklistSchema.parse(value ?? {}); }
