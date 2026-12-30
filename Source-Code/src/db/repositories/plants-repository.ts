import type { SQLiteDatabase } from 'expo-sqlite';

import type { Plant, PlantListItem } from '@/types';
import { nowIso } from '@/lib/date';
import { runDbTransaction, notifyDataChanged } from '../sqlite';
import { mapPlantRow, type PlantRow } from './mappers';

export interface PlantFilter {
  query?: string;
  region?: string;
  favoritesOnly?: boolean;
  includeUnpublished?: boolean;
  limit?: number;
}

export async function listPlantsLocal(
  db: SQLiteDatabase,
  userId: string,
  filter: PlantFilter = {}
): Promise<PlantListItem[]> {
  const clauses = ['p.deleted_at IS NULL'];
  const params: (string | number)[] = [];

  if (!filter.includeUnpublished) {
    clauses.push('p.is_published = 1');
  }
  if (filter.favoritesOnly) {
    clauses.push('f.user_id IS NOT NULL');
  }
  if (filter.query && filter.query.trim()) {
    const like = `%${filter.query.trim()}%`;
    clauses.push(
      '(p.common_name LIKE ? OR p.scientific_name LIKE ? OR COALESCE(p.family, \'\') LIKE ? OR COALESCE(p.native_region, \'\') LIKE ?)'
    );
    params.push(like, like, like, like);
  }
  if (filter.region && filter.region.trim()) {
    clauses.push('COALESCE(p.native_region, \'\') LIKE ?');
    params.push(`%${filter.region.trim()}%`);
  }
  params.push(filter.limit ?? 500);

  const rows = await db.getAllAsync<
    PlantRow & { is_favorite: number; note_count: number }
  >(
    `SELECT p.*,
            CASE WHEN f.plant_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite,
            (
              SELECT COUNT(*) FROM plant_notes_local n
              WHERE n.plant_id = p.id AND n.user_id = ? AND n.deleted_at IS NULL
            ) AS note_count
     FROM plants_local p
     LEFT JOIN favorites_local f
       ON f.plant_id = p.id AND f.user_id = ? AND f.deleted_at IS NULL
     WHERE ${clauses.join(' AND ')}
     ORDER BY p.common_name COLLATE NOCASE ASC
     LIMIT ?`,
    ...([userId, userId, ...params] as (string | number)[])
  );

  return rows.map((row) => ({
    ...mapPlantRow(row),
    isFavorite: Boolean(row.is_favorite),
    noteCount: Number(row.note_count ?? 0),
  }));
}

export async function getPlantLocal(
  db: SQLiteDatabase,
  plantId: string
): Promise<Plant | null> {
  const row = await db.getFirstAsync<PlantRow>(
    'SELECT * FROM plants_local WHERE id = ? AND deleted_at IS NULL',
    plantId
  );
  return row ? mapPlantRow(row) : null;
}

export async function getFavoritePlantIdsLocal(
  db: SQLiteDatabase,
  userId: string
): Promise<Set<string>> {
  const rows = await db.getAllAsync<{ plant_id: string }>(
    'SELECT plant_id FROM favorites_local WHERE user_id = ? AND deleted_at IS NULL',
    userId
  );
  return new Set(rows.map((r) => r.plant_id));
}

export async function upsertPlantsFromServerInner(
  db: SQLiteDatabase,
  plants: Plant[]
): Promise<void> {
  const syncedAt = Date.now();
  for (const plant of plants) {
    await db.runAsync(
      `INSERT INTO plants_local (
        id, common_name, scientific_name, family, description, native_region,
        habitat, bloom_season, image_url, is_published, created_at, updated_at, deleted_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        common_name = excluded.common_name,
        scientific_name = excluded.scientific_name,
        family = excluded.family,
        description = excluded.description,
        native_region = excluded.native_region,
        habitat = excluded.habitat,
        bloom_season = excluded.bloom_season,
        image_url = excluded.image_url,
        is_published = excluded.is_published,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at,
        synced_at = excluded.synced_at`,
      plant.id,
      plant.commonName,
      plant.scientificName,
      plant.family,
      plant.description,
      plant.nativeRegion,
      plant.habitat,
      plant.bloomSeason,
      plant.imageUrl,
      plant.isPublished ? 1 : 0,
      plant.createdAt,
      plant.updatedAt,
      plant.deletedAt,
      syncedAt
    );
  }
}

export async function upsertPlantsFromServer(
  db: SQLiteDatabase,
  plants: Plant[]
): Promise<void> {
  if (plants.length === 0) return;
  await runDbTransaction(db, () => upsertPlantsFromServerInner(db, plants));
  notifyDataChanged();
}

export async function applyPlantSoftDeleteLocal(
  db: SQLiteDatabase,
  plantId: string
): Promise<void> {
  const now = nowIso();
  await runDbTransaction(db, () =>
    db.runAsync(
      'UPDATE plants_local SET deleted_at = ?, updated_at = ? WHERE id = ?',
      now,
      now,
      plantId
    )
  );
  notifyDataChanged();
}
