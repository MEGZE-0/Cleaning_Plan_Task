import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

const KEY_NAME = 'cleaning-plan.sqlite-key.v1';
let opening: Promise<SQLiteDatabase> | undefined;
async function databaseKey(): Promise<string> {
  let key = await SecureStore.getItemAsync(KEY_NAME, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  if (!key) {
    key = Array.from(await Crypto.getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
    await SecureStore.setItemAsync(KEY_NAME, key, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  }
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error('The secure offline database key is invalid; local data was not opened.');
  return key;
}
export async function getDatabase(): Promise<SQLiteDatabase> {
  opening ??= (async () => {
    const key = await databaseKey();
    const db = await SQLite.openDatabaseAsync('cleaning-plan.db');
    try {
      await db.execAsync(`PRAGMA key = '${key}'; PRAGMA foreign_keys = ON;`);
      const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
      if (!cipher?.cipher_version) throw new Error('Encrypted offline storage requires the SQLCipher Android or iOS build.');
      await db.execAsync(`
      CREATE TABLE IF NOT EXISTS cached_rooms (
        owner_id TEXT NOT NULL, room_id TEXT NOT NULL, name TEXT NOT NULL, floor TEXT NOT NULL, qr_token TEXT NOT NULL,
        schedule_id TEXT NOT NULL, occurrence_date TEXT NOT NULL, window_start TEXT NOT NULL, window_end TEXT NOT NULL,
        starts_at TEXT NOT NULL, ends_at TEXT NOT NULL, status TEXT NOT NULL, cached_at INTEGER NOT NULL,
        PRIMARY KEY(owner_id, room_id, schedule_id, occurrence_date)
      );
      CREATE INDEX IF NOT EXISTS cached_rooms_owner_idx ON cached_rooms(owner_id);
      CREATE TABLE IF NOT EXISTS pending_scans (
        scan_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, qr_token TEXT NOT NULL, scanned_at TEXT NOT NULL,
        checklist TEXT NOT NULL DEFAULT '{}', photo_uri TEXT, status TEXT NOT NULL DEFAULT 'queued',
        attempts INTEGER NOT NULL DEFAULT 0, next_attempt_at INTEGER NOT NULL DEFAULT 0, last_error TEXT,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS pending_scans_owner_status_idx ON pending_scans(owner_id, status, next_attempt_at);
      `);
      await db.runAsync("UPDATE pending_scans SET status = 'retry', last_error = 'Recovered after app restart' WHERE status = 'syncing'");
      return db;
    } catch (error) {
      await db.closeAsync().catch(() => undefined);
      throw error;
    }
  })();
  try { return await opening; } catch (error) { opening = undefined; throw error; }
}
