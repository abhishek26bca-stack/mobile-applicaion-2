import type { SQLiteDatabase } from 'expo-sqlite';

import type { Profile } from '@/types';
import { mapProfileRow } from './mappers';
import { runDbTransaction } from '../sqlite';

export async function getProfileLocal(
  db: SQLiteDatabase,
  userId: string
): Promise<Profile | null> {
  const row = await db.getFirstAsync<{
    id: string;
    email: string;
    display_name: string | null;
    role: string;
    created_at: string;
    updated_at: string;
  }>('SELECT * FROM profile_local WHERE id = ?', userId);
  return row ? mapProfileRow(row) : null;
}

export async function upsertProfileLocal(
  db: SQLiteDatabase,
  profile: Profile
): Promise<void> {
  await runDbTransaction(db, () =>
    db.runAsync(
      `INSERT INTO profile_local (id, email, display_name, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         email = excluded.email,
         display_name = excluded.display_name,
         role = excluded.role,
         updated_at = excluded.updated_at`,
      profile.id,
      profile.email,
      profile.displayName,
      profile.role,
      profile.createdAt,
      profile.updatedAt
    )
  );
}
