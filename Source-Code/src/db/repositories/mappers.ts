import type {
  Favorite,
  NoteConflict,
  OutboxItem,
  Plant,
  PlantNote,
  Profile,
  SyncState,
  UserRole,
} from '@/types';

export interface PlantRow {
  id: string;
  common_name: string;
  scientific_name: string;
  family: string | null;
  description: string | null;
  native_region: string | null;
  habitat: string | null;
  bloom_season: string | null;
  image_url: string | null;
  sunlight?: string | null;
  soil?: string | null;
  water?: string | null;
  growing_conditions?: string | null;
  is_published: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface NoteRow {
  id: string;
  plant_id: string;
  user_id: string;
  title: string | null;
  body: string;
  location_text: string | null;
  observed_at: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_state: string;
  last_server_updated_at: string | null;
}

export interface FavoriteRow {
  user_id: string;
  plant_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  sync_state: string;
}

export function toSyncState(value: string | null | undefined): SyncState {
  if (value === 'pending' || value === 'conflict') return value;
  return 'synced';
}

export function mapPlantRow(row: PlantRow): Plant {
  return {
    id: row.id,
    commonName: row.common_name,
    scientificName: row.scientific_name,
    family: row.family,
    description: row.description,
    nativeRegion: row.native_region,
    habitat: row.habitat,
    bloomSeason: row.bloom_season,
    imageUrl: row.image_url,
    sunlight: row.sunlight ?? null,
    soil: row.soil ?? null,
    water: row.water ?? null,
    growingConditions: row.growing_conditions ?? null,
    isPublished: Boolean(row.is_published),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
  };
}

export function mapNoteRow(row: NoteRow): PlantNote {
  return {
    id: row.id,
    plantId: row.plant_id,
    userId: row.user_id,
    title: row.title,
    body: row.body,
    locationText: row.location_text,
    observedAt: row.observed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    syncState: toSyncState(row.sync_state),
    lastServerUpdatedAt: row.last_server_updated_at,
  };
}

export function mapFavoriteRow(row: FavoriteRow): Favorite {
  return {
    userId: row.user_id,
    plantId: row.plant_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at,
    syncState: toSyncState(row.sync_state),
  };
}

export function mapProfileRow(row: {
  id: string;
  email: string;
  display_name: string | null;
  role: string;
  created_at: string;
  updated_at: string;
}): Profile {
  const role: UserRole = row.role === 'admin' ? 'admin' : 'user';
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface OutboxRow {
  id: string;
  user_id: string;
  entity_type: string;
  entity_id: string;
  operation: string;
  payload_json: string;
  client_mutation_id: string;
  base_updated_at: string | null;
  created_at: number;
  attempt_count: number;
  last_attempt_at: number | null;
  last_error: string | null;
  status: string;
}

export function mapOutboxRow(row: OutboxRow): OutboxItem {
  let payload: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(row.payload_json);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      payload = parsed as Record<string, unknown>;
    }
  } catch {
    payload = {};
  }
  return {
    id: row.id,
    userId: row.user_id,
    entityType: row.entity_type === 'favorite' ? 'favorite' : 'note',
    entityId: row.entity_id,
    operation:
      row.operation === 'create' || row.operation === 'delete' ? row.operation : 'update',
    payload,
    clientMutationId: row.client_mutation_id,
    baseUpdatedAt: row.base_updated_at,
    createdAt: row.created_at,
    attemptCount: row.attempt_count,
    lastAttemptAt: row.last_attempt_at,
    lastError: row.last_error,
    status:
      row.status === 'in_flight' || row.status === 'failed' || row.status === 'error'
        ? row.status
        : 'pending',
  };
}

export function mapConflictRow(row: {
  note_id: string;
  user_id: string;
  local_json: string;
  server_json: string;
  created_at: string;
}): NoteConflict {
  return {
    noteId: row.note_id,
    userId: row.user_id,
    localJson: row.local_json,
    serverJson: row.server_json,
    createdAt: row.created_at,
  };
}
