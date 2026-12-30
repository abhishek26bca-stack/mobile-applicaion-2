import type { SQLiteDatabase } from 'expo-sqlite';

import type { Favorite, PlantListItem } from '@/types';
import { nowIso } from '@/lib/date';
import { isGuestUserId } from '../local-user';
import { notifyDataChanged, runDbTransaction } from '../sqlite';
import { mapFavoriteRow, mapPlantRow, type FavoriteRow, type PlantRow } from './mappers';
import { enqueueMutationInner } from './outbox-repository';

export interface PulledFavoriteFields {
  userId: string;
  plantId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export async function setFavoriteLocal(
  db: SQLiteDatabase,
  userId: string,
  plantId: string,
  active: boolean
): Promise<void> {
  await runDbTransaction(db, async () => {
    const now = nowIso();
    const isGuest = isGuestUserId(userId);
    const syncState = isGuest ? 'synced' : 'pending';
    await db.runAsync(
      `INSERT INTO favorites_local (
        user_id, plant_id, created_at, updated_at, deleted_at, sync_state
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, plant_id) DO UPDATE SET
        deleted_at = excluded.deleted_at,
        updated_at = excluded.updated_at,
        sync_state = excluded.sync_state`,
      userId,
      plantId,
      now,
      now,
      active ? null : now,
      syncState
    );
    if (!isGuest) {
      await enqueueMutationInner(db, {
        userId,
        entityType: 'favorite',
        entityId: plantId,
        operation: active ? 'create' : 'delete',
        payload: { plant_id: plantId, active },
        baseUpdatedAt: null,
      });
    }
  });
  notifyDataChanged();
}

export async function listFavoritesLocal(
  db: SQLiteDatabase,
  userId: string
): Promise<PlantListItem[]> {
  const rows = await db.getAllAsync<PlantRow & { note_count: number }>(
    `SELECT p.*,
            1 AS is_favorite,
            (
              SELECT COUNT(*) FROM plant_notes_local n
              WHERE n.plant_id = p.id AND n.user_id = ? AND n.deleted_at IS NULL
            ) AS note_count
     FROM favorites_local f
     INNER JOIN plants_local p ON p.id = f.plant_id
     WHERE f.user_id = ? AND f.deleted_at IS NULL AND p.deleted_at IS NULL
     ORDER BY f.created_at DESC`,
    userId,
    userId
  );
  return rows.map((row) => ({
    ...mapPlantRow(row),
    isFavorite: true,
    noteCount: Number(row.note_count ?? 0),
  }));
}

export async function applyPulledFavoritesInner(
  db: SQLiteDatabase,
  userId: string,
  favorites: PulledFavoriteFields[]
): Promise<void> {
  for (const fav of favorites) {
    if (fav.userId !== userId) continue;
    const local = await db.getFirstAsync<FavoriteRow>(
      'SELECT * FROM favorites_local WHERE user_id = ? AND plant_id = ?',
      userId,
      fav.plantId
    );
    if (local && local.sync_state === 'pending') {
      continue; // Un-pushed local favorite toggle wins until pushed.
    }
    await db.runAsync(
      `INSERT INTO favorites_local (
        user_id, plant_id, created_at, updated_at, deleted_at, sync_state
      ) VALUES (?, ?, ?, ?, ?, 'synced')
      ON CONFLICT(user_id, plant_id) DO UPDATE SET
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        sync_state = 'synced'`,
      fav.userId,
      fav.plantId,
      fav.createdAt,
      fav.updatedAt,
      fav.deletedAt
    );
  }
}

export async function applyServerFavoriteInner(
  db: SQLiteDatabase,
  fav: PulledFavoriteFields
): Promise<void> {
  await db.runAsync(
    `INSERT INTO favorites_local (
      user_id, plant_id, created_at, updated_at, deleted_at, sync_state
    ) VALUES (?, ?, ?, ?, ?, 'synced')
    ON CONFLICT(user_id, plant_id) DO UPDATE SET
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      sync_state = 'synced'`,
    fav.userId,
    fav.plantId,
    fav.createdAt,
    fav.updatedAt,
    fav.deletedAt
  );
}

export async function getFavoriteLocal(
  db: SQLiteDatabase,
  userId: string,
  plantId: string
): Promise<Favorite | null> {
  const row = await db.getFirstAsync<FavoriteRow>(
    'SELECT * FROM favorites_local WHERE user_id = ? AND plant_id = ?',
    userId,
    plantId
  );
  return row ? mapFavoriteRow(row) : null;
}
