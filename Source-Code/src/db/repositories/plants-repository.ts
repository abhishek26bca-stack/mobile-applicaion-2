import type { SQLiteDatabase } from 'expo-sqlite';

import type { Plant, PlantListItem, SunlightCategory } from '@/types';
import { CURATED_PLANTS, CURATED_CATALOG_TIMESTAMP } from '@/data/curated-plants';
import {
  ENVIRONMENT_FILTER_PATTERNS,
  SOIL_FILTER_PATTERNS,
  WATER_FILTER_PATTERNS,
  escapeLikePattern,
  getSearchTokens,
  isEnvironmentFilter,
  isSoilFilter,
  isWaterFilter,
  normalizeSunlightFilter,
  patternGroupToSql,
  type EnvironmentFilter,
  type SoilFilter,
  type SunlightFilter,
  type WaterFilter,
} from '@/data/plant-filters';
import { nowIso } from '@/lib/date';
import { runDbTransaction, notifyDataChanged } from '../sqlite';
import { mapPlantRow, type PlantRow } from './mappers';

export interface PlantFilter {
  query?: string;
  region?: string;
  /** Legacy single-select sunlight value ('Full sun', 'Partial sun'/'Partial shade', 'Full shade', 'All'). */
  sunlight?: string | null;
  /** Multi-select sunlight categories ('Partial shade' also matches stored 'Partial sun'). */
  sunlights?: readonly (SunlightFilter | string)[];
  soilTypes?: readonly (SoilFilter | string)[];
  waterNeeds?: readonly (WaterFilter | string)[];
  environments?: readonly (EnvironmentFilter | string)[];
  favoritesOnly?: boolean;
  includeUnpublished?: boolean;
  limit?: number;
}

function sunlightSqlClause(canonical: SunlightFilter): string {
  const col = 'LOWER(TRIM(p.sunlight))';
  if (canonical === 'Full sun') return `${col} = 'full sun'`;
  if (canonical === 'Full shade') return `${col} = 'full shade'`;
  return `${col} IN ('partial shade', 'partial sun')`;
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

  // Sunlight: multi-select array takes precedence over legacy single `sunlight` string.
  let selectedSunlights: SunlightFilter[] = [];
  if (filter.sunlights && filter.sunlights.length > 0) {
    const normalized = filter.sunlights
      .map((value) => normalizeSunlightFilter(value))
      .filter((value): value is SunlightFilter => value !== null);
    selectedSunlights = Array.from(new Set(normalized));
  } else if (filter.sunlight) {
    const single = normalizeSunlightFilter(filter.sunlight);
    if (single) selectedSunlights = [single];
  }
  if (selectedSunlights.length > 0) {
    clauses.push(`(${selectedSunlights.map(sunlightSqlClause).join(' OR ')})`);
  }

  // Soil types: OR within category.
  if (filter.soilTypes && filter.soilTypes.length > 0) {
    const validSoils = Array.from(
      new Set(filter.soilTypes.filter(isSoilFilter))
    ) as SoilFilter[];
    if (validSoils.length > 0) {
      const parts = validSoils.map((soil) =>
        patternGroupToSql('p.soil', SOIL_FILTER_PATTERNS[soil], params)
      );
      clauses.push(`(${parts.join(' OR ')})`);
    }
  }

  // Water requirements: OR within category.
  if (filter.waterNeeds && filter.waterNeeds.length > 0) {
    const validWaters = Array.from(
      new Set(filter.waterNeeds.filter(isWaterFilter))
    ) as WaterFilter[];
    if (validWaters.length > 0) {
      const parts = validWaters.map((water) =>
        patternGroupToSql('p.water', WATER_FILTER_PATTERNS[water], params)
      );
      clauses.push(`(${parts.join(' OR ')})`);
    }
  }

  // Growing environment (habitat): OR within category.
  if (filter.environments && filter.environments.length > 0) {
    const validEnvs = Array.from(
      new Set(filter.environments.filter(isEnvironmentFilter))
    ) as EnvironmentFilter[];
    if (validEnvs.length > 0) {
      const parts = validEnvs.map((env) =>
        patternGroupToSql('p.habitat', ENVIRONMENT_FILTER_PATTERNS[env], params)
      );
      clauses.push(`(${parts.join(' OR ')})`);
    }
  }

  // Search: case-insensitive token match on common name OR scientific name.
  // Explicit LOWER + ESCAPE makes matching deterministic regardless of LIKE pragmas
  // and prevents user-typed % or _ from acting as wildcards.
  const tokens = getSearchTokens(filter.query);
  for (const token of tokens) {
    const like = `%${escapeLikePattern(token)}%`;
    clauses.push(
      "(LOWER(p.common_name) LIKE ? ESCAPE '\\' OR LOWER(p.scientific_name) LIKE ? ESCAPE '\\')"
    );
    params.push(like, like);
  }

  if (filter.region && filter.region.trim()) {
    clauses.push("LOWER(COALESCE(p.native_region, '')) LIKE ? ESCAPE '\\'");
    params.push(`%${escapeLikePattern(filter.region.trim().toLowerCase())}%`);
  }
  const rawLimit = filter.limit ?? 500;
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(Math.floor(rawLimit), 5000)) : 500;
  params.push(limit);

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

/**
 * Returns PlantListItems for the given IDs in the exact input order (e.g. recently viewed).
 */
export async function getPlantsByIdsLocal(
  db: SQLiteDatabase,
  userId: string,
  plantIds: string[],
  options: { publishedOnly?: boolean } = {}
): Promise<PlantListItem[]> {
  if (plantIds.length === 0) return [];
  const uniqueIds = Array.from(new Set(plantIds));
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const pubClause = options.publishedOnly ? 'AND p.is_published = 1' : '';
  const rows = await db.getAllAsync<PlantRow & { is_favorite: number; note_count: number }>(
    `SELECT p.*,
            CASE WHEN f.plant_id IS NOT NULL THEN 1 ELSE 0 END AS is_favorite,
            (
              SELECT COUNT(*) FROM plant_notes_local n
              WHERE n.plant_id = p.id AND n.user_id = ? AND n.deleted_at IS NULL
            ) AS note_count
     FROM plants_local p
     LEFT JOIN favorites_local f
       ON f.plant_id = p.id AND f.user_id = ? AND f.deleted_at IS NULL
     WHERE p.deleted_at IS NULL ${pubClause} AND p.id IN (${placeholders})`,
    userId,
    userId,
    ...uniqueIds
  );

  const byId = new Map<string, PlantListItem>();
  for (const row of rows) {
    byId.set(row.id, {
      ...mapPlantRow(row),
      isFavorite: Boolean(row.is_favorite),
      noteCount: Number(row.note_count ?? 0),
    });
  }
  return plantIds
    .map((id) => byId.get(id))
    .filter((item): item is PlantListItem => Boolean(item));
}

export async function getSunlightCountsLocal(
  db: SQLiteDatabase
): Promise<Record<SunlightCategory, number>> {
  const rows = await db.getAllAsync<{ sunlight: string | null; count: number }>(
    `SELECT sunlight, COUNT(*) AS count
     FROM plants_local
     WHERE deleted_at IS NULL AND is_published = 1 AND sunlight IS NOT NULL
     GROUP BY sunlight`
  );
  const result: Record<SunlightCategory, number> = {
    'Full sun': 0,
    'Partial sun': 0,
    'Full shade': 0,
  };
  for (const row of rows) {
    if (row.sunlight && row.sunlight in result) {
      result[row.sunlight as SunlightCategory] = Number(row.count);
    }
  }
  return result;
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
        habitat, bloom_season, image_url, sunlight, soil, water, growing_conditions,
        is_published, created_at, updated_at, deleted_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        common_name = excluded.common_name,
        scientific_name = excluded.scientific_name,
        family = excluded.family,
        description = excluded.description,
        native_region = excluded.native_region,
        habitat = excluded.habitat,
        bloom_season = excluded.bloom_season,
        image_url = excluded.image_url,
        sunlight = COALESCE(excluded.sunlight, plants_local.sunlight),
        soil = COALESCE(excluded.soil, plants_local.soil),
        water = COALESCE(excluded.water, plants_local.water),
        growing_conditions = COALESCE(excluded.growing_conditions, plants_local.growing_conditions),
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
      plant.sunlight ?? null,
      plant.soil ?? null,
      plant.water ?? null,
      plant.growingConditions ?? null,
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

const CATALOG_SEEDED_KEY = 'curated_catalog_seeded_v1';

/**
 * Bundles the curated 56-species native plant catalog into local SQLite on first run.
 * Uses INSERT ... ON CONFLICT(id) DO NOTHING so it never overwrites server/admin records
 * or user changes, and never touches mutation_outbox (plants are admin-managed online-only).
 */
export async function ensureLocalCatalogSeeded(
  db: SQLiteDatabase,
  options: { force?: boolean } = {}
): Promise<number> {
  if (!options.force) {
    const row = await db.getFirstAsync<{ value: string }>(
      `SELECT value FROM sync_state WHERE user_id = '' AND key = ?`,
      CATALOG_SEEDED_KEY
    );
    if (row?.value === '1') {
      return 0;
    }
  }

  await runDbTransaction(db, async () => {
    for (const item of CURATED_PLANTS) {
      await db.runAsync(
        `INSERT INTO plants_local (
          id, common_name, scientific_name, family, description, native_region,
          habitat, bloom_season, image_url, sunlight, soil, water, growing_conditions,
          is_published, created_at, updated_at, deleted_at, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, NULL, ?)
        ON CONFLICT(id) DO NOTHING`,
        item.id,
        item.commonName,
        item.scientificName,
        item.family,
        item.description,
        item.nativeRegion,
        item.habitat,
        item.bloomSeason,
        item.imageUrl,
        item.sunlight,
        item.soil,
        item.water,
        item.growingConditions,
        CURATED_CATALOG_TIMESTAMP,
        CURATED_CATALOG_TIMESTAMP,
        Date.now()
      );
    }
    await db.runAsync(
      `INSERT INTO sync_state (user_id, key, value) VALUES ('', ?, '1')
       ON CONFLICT(user_id, key) DO UPDATE SET value = '1'`,
      CATALOG_SEEDED_KEY
    );
  });
  notifyDataChanged();
  return CURATED_PLANTS.length;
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
