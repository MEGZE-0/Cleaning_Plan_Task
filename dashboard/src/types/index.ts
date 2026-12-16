export type UserRole = 'staff' | 'admin';
export interface UserProfile { id: string; name: string; email: string; role: UserRole; }
export interface Room { id: string; name: string; floor: string; qr_token: string; is_active: boolean; created_at: string; schedules?: Schedule[]; }
export interface Schedule { id: string; room_id: string; assigned_to: string; frequency: 'daily' | 'weekly'; days_of_week: number[]; window_start: string; window_end: string; effective_from: string; effective_until: string | null; is_active: boolean; profiles?: { id: string; name: string; email: string }; }
export interface Staff { id: string; name: string; email: string; role: 'staff'; created_at: string; assigned_rooms: Array<{ name: string; floor: string }>; active_schedule_count: number; completed_scans: number; }
export interface Page<T> { items: T[]; page: number; limit: number; total: number; pages: number; }
export interface ScanRecord { id: string; room_id: string; user_id: string; schedule_id: string; occurrence_date: string; scanned_at: string; synced_at: string; checklist: Record<string, boolean>; photo_url: string | null; has_photo: boolean; rooms: { name: string; floor: string } | null; profiles: { name: string; email: string } | null; }
export interface OverdueOccurrence { schedule_id: string; room_id: string; assigned_to?: string; occurrence_date: string; window_start: string; window_end: string; starts_at: string; ends_at: string; status: 'due' | 'done' | 'overdue' | 'missed'; room?: { name: string; floor: string }; employee?: { id: string; name: string; email: string }; }
export interface DashboardStats {
  date: string;
  kpis: { completed_today: number; overdue_today: number; missed_today: number; staff_on_duty: number; active_rooms: number; active_staff: number; assigned_today: number; remaining_today: number; completion_rate: number; on_time_rate: number };
  activity: Array<{ date: string; completed: number; overdue: number; assigned: number }>;
  floors: Array<{ floor: string; total: number; done: number; overdue: number; due: number }>;
  recent: Array<{ id: string; scanned_at: string; occurrence_date: string; checklist: Record<string, boolean>; photo_url: string | null; rooms: { name: string; floor: string } | null; profiles: { name: string; email: string } | null }>;
  overdue: OverdueOccurrence[];
}
export interface AuditVerification { valid: boolean; verified_count: number; verified_at: string; first_invalid_id?: string | null; reason?: string | null; head_sequence?: number; }
export interface AuditEvent { id: string; sequence: number; scan_id: string; actor_id: string; action: string; created_at: string; prev_hash: string; hash: string; profiles?: { name: string; email: string }; scans?: { room_id: string; rooms?: { name: string; floor: string } }; }
