import type { SQLiteDatabase } from 'expo-sqlite';

import type { SyncCursorMap } from '@/types';
import { runDbTransaction } from '../sqlite';

const DEVICE_KEY = 'device_id';
const CURSORS_KEY = 'sync_cursors';
const LAST_SYNC_KEY = 'last_sync_at';

export async function getSyncStateValue(
  db: SQLiteDatabase,
  userId: string,
  key: string
): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM sync_state WHERE user_id = ? AND key = ?',
    userId,
    key
  );
  return row?.value ?? null;
}

export async function setSyncStateValue(
  db: SQLiteDatabase,
  userId: string,
  key: string,
  value: string
): Promise<void> {
  await db.runAsync(
    `INSERT INTO sync_state (user_id, key, value) VALUES (?, ?, ?)
     ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value`,
    userId,
    key,
    value
  );
}

export async function getSyncCursors(
  db: SQLiteDatabase,
  userId: string
): Promise<SyncCursorMap> {
  const raw = await getSyncStateValue(db, userId, CURSORS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const cursors: SyncCursorMap = {};
    for (const key of ['plants', 'notes', 'favorites'] as const) {
      if (typeof parsed[key] === 'string') {
        cursors[key] = parsed[key];
      }
    }
    return cursors;
  } catch {
    return {};
  }
}

export async function saveSyncCursors(
  db: SQLiteDatabase,
  userId: string,
  cursors: SyncCursorMap
): Promise<void> {
  await setSyncStateValue(db, userId, CURSORS_KEY, JSON.stringify(cursors));
}

export async function getLastSyncAt(
  db: SQLiteDatabase,
  userId: string
): Promise<string | null> {
  return getSyncStateValue(db, userId, LAST_SYNC_KEY);
}

export async function setLastSyncAt(
  db: SQLiteDatabase,
  userId: string,
  iso: string
): Promise<void> {
  await setSyncStateValue(db, userId, LAST_SYNC_KEY, iso);
}

export async function getOrCreateDeviceId(db: SQLiteDatabase): Promise<string> {
  return runDbTransaction(db, async () => {
    const existing = await getSyncStateValue(db, '', DEVICE_KEY);
    if (existing) return existing;
    const id = `device-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    await setSyncStateValue(db, '', DEVICE_KEY, id);
    return id;
  });
}
