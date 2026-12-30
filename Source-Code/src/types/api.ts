import type { Favorite, Plant, PlantNote, Profile } from './index';

export interface ProfileDto {
  id: string;
  email: string;
  display_name: string | null;
  role: 'user' | 'admin';
  created_at: string;
  updated_at: string;
}

export interface PlantDto {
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
  is_published: boolean;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface NoteDto {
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
  client_mutation_id?: string | null;
}

export interface FavoriteDto {
  user_id: string;
  plant_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  client_mutation_id?: string | null;
}

export interface SyncPullRequestBody {
  device_id: string | null;
  cursors: Record<string, string>;
  limit: number;
}

export interface SyncPullResponseBody {
  server_time: string;
  plants: PlantDto[];
  notes: NoteDto[];
  favorites: FavoriteDto[];
  next_cursors: Record<string, string>;
}

export interface SyncPushItemBody {
  client_mutation_id: string;
  entity_type: 'note' | 'favorite';
  entity_id: string;
  operation: 'create' | 'update' | 'delete';
  base_updated_at: string | null;
  payload: Record<string, unknown>;
}

export interface SyncPushResultBody {
  client_mutation_id: string;
  entity_type: string;
  entity_id: string;
  status: 'acked' | 'conflict' | 'error';
  record: Record<string, unknown> | null;
  error: string | null;
}

export interface SyncPushRequestBody {
  device_id: string | null;
  mutations: SyncPushItemBody[];
}

export interface SyncPushResponseBody {
  server_time: string;
  results: SyncPushResultBody[];
}

export function mapProfileDto(dto: ProfileDto): Profile {
  return {
    id: dto.id,
    email: dto.email,
    displayName: dto.display_name,
    role: dto.role === 'admin' ? 'admin' : 'user',
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
  };
}

export function mapPlantDto(dto: PlantDto): Plant {
  return {
    id: dto.id,
    commonName: dto.common_name,
    scientificName: dto.scientific_name,
    family: dto.family,
    description: dto.description,
    nativeRegion: dto.native_region,
    habitat: dto.habitat,
    bloomSeason: dto.bloom_season,
    imageUrl: dto.image_url,
    sunlight: dto.sunlight ?? null,
    soil: dto.soil ?? null,
    water: dto.water ?? null,
    growingConditions: dto.growing_conditions ?? null,
    isPublished: Boolean(dto.is_published),
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    deletedAt: dto.deleted_at,
  };
}

export function mapNoteDto(dto: NoteDto): Omit<PlantNote, 'syncState'> {
  return {
    id: dto.id,
    plantId: dto.plant_id,
    userId: dto.user_id,
    title: dto.title,
    body: dto.body,
    locationText: dto.location_text,
    observedAt: dto.observed_at,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    deletedAt: dto.deleted_at,
    lastServerUpdatedAt: dto.updated_at,
  };
}

export function mapFavoriteDto(dto: FavoriteDto): Omit<Favorite, 'syncState'> {
  return {
    userId: dto.user_id,
    plantId: dto.plant_id,
    createdAt: dto.created_at,
    updatedAt: dto.updated_at,
    deletedAt: dto.deleted_at,
  };
}
