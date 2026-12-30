import type { FavoriteDto, NoteDto } from '@/types/api';

export function asNoteDto(record: Record<string, unknown> | null): NoteDto | null {
  if (!record) return null;
  if (
    typeof record.id === 'string' &&
    typeof record.plant_id === 'string' &&
    typeof record.user_id === 'string' &&
    typeof record.body === 'string' &&
    typeof record.created_at === 'string' &&
    typeof record.updated_at === 'string'
  ) {
    return {
      id: record.id,
      plant_id: record.plant_id,
      user_id: record.user_id,
      title: typeof record.title === 'string' ? record.title : null,
      body: record.body,
      location_text: typeof record.location_text === 'string' ? record.location_text : null,
      observed_at: typeof record.observed_at === 'string' ? record.observed_at : null,
      created_at: record.created_at,
      updated_at: record.updated_at,
      deleted_at: typeof record.deleted_at === 'string' ? record.deleted_at : null,
      client_mutation_id:
        typeof record.client_mutation_id === 'string' ? record.client_mutation_id : null,
    };
  }
  return null;
}

export function asFavoriteDto(
  record: Record<string, unknown> | null
): FavoriteDto | null {
  if (!record) return null;
  if (
    typeof record.user_id === 'string' &&
    typeof record.plant_id === 'string' &&
    typeof record.created_at === 'string' &&
    typeof record.updated_at === 'string'
  ) {
    return {
      user_id: record.user_id,
      plant_id: record.plant_id,
      created_at: record.created_at,
      updated_at: record.updated_at,
      deleted_at: typeof record.deleted_at === 'string' ? record.deleted_at : null,
    };
  }
  return null;
}
