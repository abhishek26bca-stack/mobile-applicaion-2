import type { SQLiteDatabase } from 'expo-sqlite';

import { ApiError, syncPull, syncPush } from '@/services/api-client';
import { mapFavoriteDto, mapPlantDto, mapNoteDto } from '@/types/api';
import type { NoteDto, SyncPullResponseBody } from '@/types/api';
import type { SyncCursorMap } from '@/types';
import { runDbTransaction, notifyDataChanged } from '@/db/sqlite';
import { upsertPlantsFromServerInner } from '@/db/repositories/plants-repository';
import {
  applyPulledNotesInner,
  recordNoteConflictInner,
  upsertServerNoteDtoInner,
} from '@/db/repositories/notes-repository';
import {
  applyPulledFavoritesInner,
  applyServerFavoriteInner,
} from '@/db/repositories/favorites-repository';
import {
  listSyncableOutbox,
  markOutboxError,
  markOutboxInFlight,
  releaseOutboxInFlightTracking,
  resetOutboxItemsToPendingInner,
} from '@/db/repositories/outbox-repository';
import {
  getOrCreateDeviceId,
  getSyncCursors,
  saveSyncCursors,
  setLastSyncAt,
} from '@/db/repositories/sync-state-repository';
import { cleanCursors, toSyncPushItem } from './outbox';
import { asFavoriteDto, asNoteDto } from './conflict';

const MAX_PULL_PAGES = 5;
const MAX_PUSH_ROUNDS = 5;
const PUSH_BATCH_SIZE = 50;

const activeSyncs = new Map<string, Promise<SyncRunResult>>();

function isRetryableApiError(error: unknown): boolean {
  if (!(error instanceof ApiError)) return true;
  return (
    error.status === 0 ||
    error.status === 408 ||
    error.status === 429 ||
    error.status >= 500
  );
}

export interface SyncRunResult {
  pushedCount: number;
  conflictCount: number;
}

/**
 * Serialized sync per user. Concurrent callers share the in-flight run.
 */
export function runSyncCycle(db: SQLiteDatabase, userId: string): Promise<SyncRunResult> {
  const existing = activeSyncs.get(userId);
  if (existing) return existing;

  const run = executeSyncCycle(db, userId).finally(() => {
    activeSyncs.delete(userId);
  });
  activeSyncs.set(userId, run);
  return run;
}

async function applyPullResponseInner(
  db: SQLiteDatabase,
  userId: string,
  response: SyncPullResponseBody,
  currentCursors: SyncCursorMap
): Promise<SyncCursorMap> {
  const plants = response.plants.map(mapPlantDto);
  await upsertPlantsFromServerInner(db, plants);
  await applyPulledNotesInner(db, userId, response.notes.map(mapNoteDto));
  await applyPulledFavoritesInner(db, userId, response.favorites.map(mapFavoriteDto));

  const nextCursors: SyncCursorMap = { ...currentCursors };
  for (const key of ['plants', 'notes', 'favorites'] as const) {
    const value = response.next_cursors[key];
    if (typeof value === 'string' && value) {
      nextCursors[key] = value;
    }
  }
  await saveSyncCursors(db, userId, nextCursors);
  return nextCursors;
}

async function pullChanges(
  db: SQLiteDatabase,
  userId: string,
  deviceId: string
): Promise<SyncCursorMap> {
  let cursors = await getSyncCursors(db, userId);

  for (let page = 0; page < MAX_PULL_PAGES; page += 1) {
    const response = await syncPull({
      device_id: deviceId,
      cursors: cleanCursors(cursors),
      limit: 500,
    });

    await runDbTransaction(db, async () => {
      cursors = await applyPullResponseInner(db, userId, response, cursors);
      if (response.server_time) {
        await setLastSyncAt(db, userId, response.server_time);
      }
    });

    // Advance next page using updated cursors; stop when no collection filled the page.
    const pulledFullPage =
      response.plants.length >= 500 ||
      response.notes.length >= 500 ||
      response.favorites.length >= 500;
    if (!pulledFullPage) break;
  }
  return cursors;
}

async function remainingOutboxCountForNote(
  db: SQLiteDatabase,
  userId: string,
  noteId: string
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM mutation_outbox
     WHERE user_id = ? AND entity_type = 'note' AND entity_id = ?`,
    userId,
    noteId
  );
  return Number(row?.count ?? 0);
}

async function remainingOutboxCountForFavorite(
  db: SQLiteDatabase,
  userId: string,
  plantId: string
): Promise<number> {
  const row = await db.getFirstAsync<{ count: number }>(
    `SELECT COUNT(*) AS count FROM mutation_outbox
     WHERE user_id = ? AND entity_type = 'favorite' AND entity_id = ?`,
    userId,
    plantId
  );
  return Number(row?.count ?? 0);
}

async function processPushResult(
  db: SQLiteDatabase,
  userId: string,
  item: {
    id: string;
    clientMutationId: string;
    entityType: 'note' | 'favorite';
    entityId: string;
    operation: 'create' | 'update' | 'delete';
  },
  result:
    | {
        status: 'acked' | 'conflict' | 'error';
        record: Record<string, unknown> | null;
        error: string | null;
      }
    | undefined
): Promise<'pushed' | 'conflict' | 'error'> {
  if (!result) {
    await markOutboxError(db, item.clientMutationId, 'Missing result from server', true);
    return 'error';
  }

  if (result.status === 'acked') {
    // Remove only the specific acked mutation (a newer edit may have been queued meanwhile).
    await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', item.id);

    if (item.entityType === 'note') {
      const noteDto = asNoteDto(result.record);
      if (noteDto && noteDto.user_id === userId) {
        const remaining = await remainingOutboxCountForNote(db, userId, item.entityId);
        if (remaining > 0) {
          // Rebase remaining local mutations on the just-accepted server timestamp so they don't
          // conflict against our own previous push (and deferred updates get their base set).
          await db.runAsync(
            `UPDATE mutation_outbox SET base_updated_at = ?
             WHERE user_id = ? AND entity_type = 'note' AND entity_id = ?`,
            noteDto.updated_at,
            userId,
            item.entityId
          );
          await db.runAsync(
            `UPDATE plant_notes_local SET last_server_updated_at = ?, sync_state = 'pending' WHERE id = ? AND user_id = ?`,
            noteDto.updated_at,
            item.entityId,
            userId
          );
        } else {
          await upsertServerNoteDtoInner(db, userId, noteDto, 'synced');
        }
      } else if (item.operation === 'delete') {
        await db.runAsync(
          'DELETE FROM plant_notes_local WHERE id = ? AND user_id = ?',
          item.entityId,
          userId
        );
      }
    } else {
      const favDto = asFavoriteDto(result.record);
      const remaining = await remainingOutboxCountForFavorite(db, userId, item.entityId);
      if (favDto && favDto.user_id === userId && remaining === 0) {
        await applyServerFavoriteInner(db, mapFavoriteDto(favDto));
      }
    }
    return 'pushed';
  }

  if (result.status === 'conflict') {
    const noteDto: NoteDto | null = asNoteDto(result.record);
    await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', item.id);
    // Remove superseded pending edits for this note; local note row still holds the user's text.
    await db.runAsync(
      `DELETE FROM mutation_outbox
       WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'failed', 'error')`,
      userId,
      item.entityType,
      item.entityId
    );

    if (noteDto && item.entityType === 'note') {
      await recordNoteConflictInner(db, userId, item.entityId, noteDto);
      if (item.operation === 'delete') {
        // Make a delete-vs-edit conflict visible in the user's note list for review.
        await db.runAsync(
          `UPDATE plant_notes_local SET deleted_at = NULL WHERE id = ? AND user_id = ?`,
          item.entityId,
          userId
        );
      }
    }
    return 'conflict';
  }

  // Non-retryable item-level error (invalid reference, permission, etc.)
  await markOutboxError(db, item.clientMutationId, result.error || 'Rejected by server', false);
  return 'error';
}

async function applyPushResults(
  db: SQLiteDatabase,
  userId: string,
  items: {
    id: string;
    clientMutationId: string;
    entityType: 'note' | 'favorite';
    entityId: string;
    operation: 'create' | 'update' | 'delete';
  }[],
  resultsByMutationId: Map<
    string,
    { status: 'acked' | 'conflict' | 'error'; record: Record<string, unknown> | null; error: string | null }
  >
): Promise<{ pushed: number; conflicts: number }> {
  let pushed = 0;
  let conflicts = 0;
  for (const item of items) {
    const outcome = await processPushResult(
      db,
      userId,
      item,
      resultsByMutationId.get(item.clientMutationId)
    );
    if (outcome === 'pushed') pushed += 1;
    if (outcome === 'conflict') conflicts += 1;
  }
  return { pushed, conflicts };
}

async function pushOutbox(
  db: SQLiteDatabase,
  userId: string,
  deviceId: string
): Promise<{ pushedCount: number; conflictCount: number }> {
  let pushedCount = 0;
  let conflictCount = 0;

  for (let round = 0; round < MAX_PUSH_ROUNDS; round += 1) {
    const batch = await listSyncableOutbox(db, userId, PUSH_BATCH_SIZE);
    if (batch.length === 0) break;

    const batchIds = batch.map((item) => item.id);
    await markOutboxInFlight(db, batchIds);

    try {
      const response = await syncPush({
        device_id: deviceId,
        mutations: batch.map(toSyncPushItem),
      });
      const resultsMap = new Map(
        response.results.map((result) => [result.client_mutation_id, result])
      );
      const summary = await runDbTransaction(db, () =>
        applyPushResults(db, userId, batch, resultsMap)
      );
      pushedCount += summary.pushed;
      conflictCount += summary.conflicts;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        // Restore batch to pending so user can re-authenticate and sync without losing work.
        await runDbTransaction(db, () =>
          resetOutboxItemsToPendingInner(db, batchIds)
        );
        throw error;
      }

      if (error instanceof ApiError && (error.status === 400 || error.status === 422)) {
        // Whole-batch validation failure: isolate offending item(s) one by one.
        await runDbTransaction(db, () =>
          resetOutboxItemsToPendingInner(db, batchIds)
        );
        for (const item of batch) {
          try {
            const single = await syncPush({
              device_id: deviceId,
              mutations: [toSyncPushItem(item)],
            });
            const map = new Map(
              single.results.map((result) => [result.client_mutation_id, result])
            );
            const summary = await runDbTransaction(db, () =>
              applyPushResults(db, userId, [item], map)
            );
            pushedCount += summary.pushed;
            conflictCount += summary.conflicts;
          } catch (itemError) {
            const msg =
              itemError instanceof Error ? itemError.message : 'Failed to push change';
            await runDbTransaction(db, () =>
              markOutboxError(
                db,
                item.clientMutationId,
                msg,
                isRetryableApiError(itemError)
              )
            );
          }
        }
        continue;
      }

      // Transient network/server failure: mark items failed with backoff and stop pushing.
      const message =
        error instanceof Error ? error.message : 'Network error while pushing changes';
      await runDbTransaction(db, async () => {
        for (const item of batch) {
          await markOutboxError(db, item.clientMutationId, message, true);
        }
      });
      throw error;
    } finally {
      releaseOutboxInFlightTracking(batchIds);
    }
  }

  return { pushedCount, conflictCount };
}

async function executeSyncCycle(
  db: SQLiteDatabase,
  userId: string
): Promise<SyncRunResult> {
  const deviceId = await getOrCreateDeviceId(db);
  await pullChanges(db, userId, deviceId);
  const pushSummary = await pushOutbox(db, userId, deviceId);
  await pullChanges(db, userId, deviceId);

  notifyDataChanged();
  return pushSummary;
}
