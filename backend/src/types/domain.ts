export type UserRole = 'staff' | 'admin';
export interface AuthenticatedUser { id: string; name: string; email: string; role: UserRole; }
export type Frequency = 'daily' | 'weekly';
export type CleaningStatus = 'due' | 'done' | 'overdue' | 'missed';
export interface ScheduleLike {
  id: string;
  room_id: string;
  assigned_to?: string;
  frequency: Frequency;
  days_of_week: number[];
  window_start: string;
  window_end: string;
  is_active?: boolean;
  effective_from?: string;
  effective_until?: string | null;
}
export interface Occurrence {
  schedule_id: string;
  room_id: string;
  assigned_to?: string;
  occurrence_date: string;
  window_start: string;
  window_end: string;
  starts_at: string;
  ends_at: string;
  status: CleaningStatus;
}
