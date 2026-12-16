export type UserRole = 'staff' | 'admin';
export interface UserProfile { id: string; name: string; email: string; role: UserRole; }
export interface Session { access_token: string; refresh_token: string; expires_at: number; user: UserProfile; }
export type RoomStatus = 'due' | 'done' | 'overdue';
export interface AssignedRoom {
  id: string; name: string; floor: string; qr_token: string; is_active: boolean; schedule_id: string;
  occurrence_date: string; window_start: string; window_end: string; starts_at: string; ends_at: string; status: RoomStatus; synced_at: string | null;
}
export interface RoomListResponse { date: string; rooms: AssignedRoom[]; summary: { total: number; done: number; due: number; overdue: number }; }
export interface ScanChecklist { floor_cleaned: boolean; surfaces_cleaned: boolean; waste_removed: boolean; supplies_replenished: boolean; final_inspection: boolean; }
export type QueueStatus = 'queued' | 'syncing' | 'retry' | 'photo_pending' | 'rejected';
export interface PendingScan {
  scan_id: string; owner_id: string; qr_token: string; scanned_at: string; checklist: string;
  photo_uri: string | null; status: QueueStatus; attempts: number; next_attempt_at: number; last_error: string | null; created_at: number;
}
export interface ScanHistoryItem {
  id: string; occurrence_date: string; scanned_at: string; synced_at: string; checklist: Record<string, boolean>;
  photo_url: string | null; has_photo: boolean; rooms: { name: string; floor: string } | null;
}
export interface ApiPage<T> { items: T[]; page: number; limit: number; total: number; pages: number; }
export interface ApiErrorBody { statusCode: number; error: string; message: string; }
