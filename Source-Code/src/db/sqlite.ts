import type { SQLiteDatabase } from 'expo-sqlite';

import { DATABASE_VERSION, MIGRATION_001_SQL, MIGRATION_002_SQL } from './schema';

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  await db.execAsync('PRAGMA foreign_keys = ON;');
  try {
    await db.execAsync('PRAGMA journal_mode = WAL;');
  } catch {
    // Some web/WASM storage backends manage journal mode internally.
  }
  const result = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let currentVersion = result?.user_version ?? 0;

  if (currentVersion >= DATABASE_VERSION) {
    return;
  }

  if (currentVersion === 0) {
    await db.execAsync(MIGRATION_001_SQL);
    currentVersion = 1;
  }

  if (currentVersion < 2) {
    await db.execAsync(MIGRATION_002_SQL);
    currentVersion = 2;
  }

  await db.execAsync(`PRAGMA user_version = ${currentVersion};`);
}

/**
 * Serializes write transactions on a single JS promise chain so concurrent writes
 * never interleave inside withTransactionAsync (which shares a connection).
 */
let writeChain: Promise<unknown> = Promise.resolve();

export function runDbTransaction<T>(
  db: SQLiteDatabase,
  task: () => Promise<T>
): Promise<T> {
  const next = writeChain.then(async () => {
    let result!: T;
    await db.withTransactionAsync(async () => {
      result = await task();
    });
    return result;
  });
  writeChain = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

// Lightweight pub/sub so React screens re-query SQLite after any local write or sync apply.
type Listener = () => void;
const listeners = new Set<Listener>();
let dataVersion = 0;

export function subscribeToDataChanges(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getDataVersion(): number {
  return dataVersion;
}

export function notifyDataChanged(): void {
  dataVersion += 1;
  for (const listener of listeners) {
    listener();
  }
}
