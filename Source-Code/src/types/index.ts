export type UserRole = 'user' | 'admin';

export interface Profile {
  id: string;
  email: string;
  displayName: string | null;
  role: UserRole;
  createdAt: string;
  updatedAt: string;
}

export type SunlightCategory = 'Full sun' | 'Partial sun' | 'Full shade';

export const SUNLIGHT_CATEGORIES: readonly SunlightCategory[] = [
  'Full sun',
  'Partial sun',
  'Full shade',
];

export interface Plant {
  id: string;
  commonName: string;
  scientificName: string;
  family: string | null;
  description: string | null;
  nativeRegion: string | null;
  habitat: string | null;
  bloomSeason: string | null;
  imageUrl: string | null;
  sunlight: string | null;
  soil: string | null;
  water: string | null;
  growingConditions: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export type PlantListItem = Plant & {
  isFavorite: boolean;
  noteCount: number;
};

export type SyncState = 'synced' | 'pending' | 'conflict';

export interface PlantNote {
  id: string;
  plantId: string;
  userId: string;
  title: string | null;
  body: string;
  locationText: string | null;
  observedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncState: SyncState;
  lastServerUpdatedAt: string | null;
}

export interface NoteListItem extends PlantNote {
  plantCommonName: string | null;
  plantScientificName: string | null;
}

export interface NoteConflict {
  noteId: string;
  userId: string;
  localJson: string;
  serverJson: string;
  createdAt: string;
}

export interface Favorite {
  userId: string;
  plantId: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  syncState: SyncState;
}

export type MutationEntityType = 'note' | 'favorite';
export type MutationOperation = 'create' | 'update' | 'delete';
export type OutboxStatus = 'pending' | 'in_flight' | 'failed' | 'error';

export interface OutboxItem {
  id: string;
  userId: string;
  entityType: MutationEntityType;
  entityId: string;
  operation: MutationOperation;
  payload: Record<string, unknown>;
  clientMutationId: string;
  baseUpdatedAt: string | null;
  createdAt: number;
  attemptCount: number;
  lastAttemptAt: number | null;
  lastError: string | null;
  status: OutboxStatus;
}

export type SyncCursorMap = Partial<Record<'plants' | 'notes' | 'favorites', string>>;

export interface SyncStatusSummary {
  isOnline: boolean;
  isSyncing: boolean;
  lastSyncAt: string | null;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastError: string | null;
}
