import type { SQLiteDatabase } from 'expo-sqlite';

import type {
  MutationEntityType,
  MutationOperation,
  OutboxItem,
} from '@/types';
import { createUuid } from '@/lib/id';
import { notifyDataChanged, runDbTransaction } from '../sqlite';
import { mapOutboxRow, type OutboxRow } from './mappers';

export interface EnqueueMutationInput {
  userId: string;
  entityType: MutationEntityType;
  entityId: string;
  operation: MutationOperation;
  payload: Record<string, unknown>;
  baseUpdatedAt?: string | null;
}

/**
 * Compacts pending mutations for the same entity so a user editing a note 5 times
 * offline pushes a single clean mutation instead of a long chain.
 */
export async function enqueueMutationInner(
  db: SQLiteDatabase,
  input: EnqueueMutationInput
): Promise<void> {
  const { userId, entityType, entityId, operation, payload } = input;
  const baseUpdatedAt = input.baseUpdatedAt ?? null;

  const existingRows = await db.getAllAsync<OutboxRow>(
    `SELECT * FROM mutation_outbox
     WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'failed', 'error')
     ORDER BY created_at ASC, rowid ASC`,
    userId,
    entityType,
    entityId
  );
  const existing = existingRows.map(mapOutboxRow);

  if (entityType === 'favorite') {
    const active = operation !== 'delete' && payload.active !== false;
    const mergedPayload = { plant_id: entityId, active };
    const firstFav = existing[0] ?? null;
    if (firstFav) {
      await db.runAsync(
        `UPDATE mutation_outbox
         SET operation = ?, payload_json = ?, status = 'pending', last_error = NULL
         WHERE id = ?`,
        active ? 'create' : 'delete',
        JSON.stringify(mergedPayload),
        firstFav.id
      );
      // Remove any extra duplicate pending rows for the same favorite.
      for (const extra of existing) {
        if (extra.id !== firstFav.id) {
          await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', extra.id);
        }
      }
      return;
    }
    await insertOutboxRow(db, {
      userId,
      entityType,
      entityId,
      operation: active ? 'create' : 'delete',
      payload: mergedPayload,
      clientMutationId: createUuid(),
      baseUpdatedAt: null,
    });
    return;
  }

  // entityType === 'note'
  const first =
    existing.find(
      (item) => !(item.operation === 'update' && !item.baseUpdatedAt)
    ) ?? null;

  if (operation === 'delete') {
    for (const item of existing) {
      await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', item.id);
    }
    await insertOutboxRow(db, {
      userId,
      entityType,
      entityId,
      operation: 'delete',
      payload: {},
      clientMutationId: createUuid(),
      baseUpdatedAt,
    });
    return;
  }

  if (first && (first.operation === 'create' || first.operation === 'update')) {
    // Merge duplicate rows and any deferred null-base updates in chronological order.
    const mergedPayload: Record<string, unknown> = { ...first.payload };
    for (const extra of existing) {
      if (extra.id === first.id) continue;
      Object.assign(mergedPayload, extra.payload);
      await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', extra.id);
    }
    Object.assign(mergedPayload, payload);

    const effectiveBase =
      first.operation === 'create' ? null : (first.baseUpdatedAt ?? baseUpdatedAt);
    await db.runAsync(
      `UPDATE mutation_outbox
       SET operation = ?, payload_json = ?, base_updated_at = ?, status = 'pending', last_error = NULL
       WHERE id = ?`,
      first.operation,
      JSON.stringify(mergedPayload),
      effectiveBase,
      first.id
    );
    return;
  }

  const inFlightCreate = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM mutation_outbox
     WHERE user_id = ? AND entity_type = ? AND entity_id = ?
       AND status = 'in_flight' AND operation = 'create'
     LIMIT 1`,
    userId,
    entityType,
    entityId
  );

  if (inFlightCreate) {
    // A create for this note is currently being pushed. Keep at most ONE deferred update
    // with no base yet; processPushResult rebases its base_updated_at to the create's server
    // updated_at on ack (or a later edit absorbs it once the create returns to pending/failed).
    // listSyncableOutbox never pushes note updates with a NULL base_updated_at, so this can
    // never cause a duplicate create, a false self-conflict, or a last-write-wins overwrite.
    const deferredUpdates = existing.filter(
      (item) => item.operation === 'update' && !item.baseUpdatedAt
    );
    const target = deferredUpdates[0];
    if (target) {
      const mergedDeferred: Record<string, unknown> = { ...target.payload };
      for (const extra of deferredUpdates.slice(1)) {
        Object.assign(mergedDeferred, extra.payload);
        await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', extra.id);
      }
      Object.assign(mergedDeferred, payload);
      await db.runAsync(
        `UPDATE mutation_outbox
         SET payload_json = ?, base_updated_at = NULL, status = 'pending', last_error = NULL
         WHERE id = ?`,
        JSON.stringify(mergedDeferred),
        target.id
      );
      return;
    }

    await insertOutboxRow(db, {
      userId,
      entityType,
      entityId,
      operation: 'update',
      payload,
      clientMutationId: createUuid(),
      baseUpdatedAt: null,
    });
    return;
  }

  // No merge target: absorb any leftover rows into a single clean mutation.
  const mergedLeftover: Record<string, unknown> = {};
  for (const item of existing) {
    Object.assign(mergedLeftover, item.payload);
    await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', item.id);
  }
  Object.assign(mergedLeftover, payload);

  await insertOutboxRow(db, {
    userId,
    entityType,
    entityId,
    operation: operation === 'create' ? 'create' : 'update',
    payload: mergedLeftover,
    clientMutationId: createUuid(),
    baseUpdatedAt: operation === 'create' ? null : baseUpdatedAt,
  });
}

async function insertOutboxRow(
  db: SQLiteDatabase,
  row: {
    userId: string;
    entityType: MutationEntityType;
    entityId: string;
    operation: MutationOperation;
    payload: Record<string, unknown>;
    clientMutationId: string;
    baseUpdatedAt: string | null;
  }
): Promise<void> {
  await db.runAsync(
    `INSERT INTO mutation_outbox (
      id, user_id, entity_type, entity_id, operation, payload_json,
      client_mutation_id, base_updated_at, created_at, status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
    createUuid(),
    row.userId,
    row.entityType,
    row.entityId,
    row.operation,
    JSON.stringify(row.payload),
    row.clientMutationId,
    row.baseUpdatedAt,
    Date.now()
  );
}

/**
 * Tracks rows genuinely in flight in THIS process so listSyncableOutbox can recover
 * rows stranded by a killed app (not in this set) without double-pushing live ones.
 */
const activeInFlightIds = new Set<string>();

export async function listSyncableOutbox(
  db: SQLiteDatabase,
  userId: string,
  limit = 50
): Promise<OutboxItem[]> {
  const { rows, cleanedUp } = await runDbTransaction(db, async () => {
    // Reset only in_flight rows not owned by an active request in this process (crash leftovers).
    const inFlightRows = await db.getAllAsync<{ id: string }>(
      `SELECT id FROM mutation_outbox WHERE user_id = ? AND status = 'in_flight'`,
      userId
    );
    const orphanedInFlightIds = inFlightRows
      .map((r) => r.id)
      .filter((id) => !activeInFlightIds.has(id));
    if (orphanedInFlightIds.length > 0) {
      const placeholders = orphanedInFlightIds.map(() => '?').join(', ');
      await db.runAsync(
        `UPDATE mutation_outbox SET status = 'pending' WHERE id IN (${placeholders})`,
        ...orphanedInFlightIds
      );
    }

    const fetched = await db.getAllAsync<OutboxRow>(
      `SELECT * FROM mutation_outbox
       WHERE user_id = ? AND status IN ('pending', 'failed')
       ORDER BY created_at ASC, rowid ASC
       LIMIT 200`,
      userId
    );

    let cleanupCount = 0;
    for (const row of fetched) {
      // Deferred note rows (update/delete queued behind an in-flight create) have NULL base
      // until that create acks. Self-heal them if their create row no longer exists.
      if (
        row.entity_type !== 'note' ||
        row.operation === 'create' ||
        row.base_updated_at !== null
      ) {
        continue;
      }

      const createRow = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM mutation_outbox
         WHERE user_id = ? AND entity_type = 'note' AND entity_id = ? AND operation = 'create'
         LIMIT 1`,
        userId,
        row.entity_id
      );
      if (createRow) {
        continue; // Legitimately waiting for its create (queued or in flight) to push and rebase it.
      }

      const localNote = await db.getFirstAsync<{
        last_server_updated_at: string | null;
        deleted_at: string | null;
        plant_id: string;
        title: string | null;
        body: string;
        location_text: string | null;
        observed_at: string | null;
      }>(
        `SELECT last_server_updated_at, deleted_at, plant_id, title, body, location_text, observed_at
         FROM plant_notes_local WHERE user_id = ? AND id = ?`,
        userId,
        row.entity_id
      );

      if (!localNote) {
        // No local note exists anymore: never push an orphan row that could resurrect it.
        await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', row.id);
        row.status = 'error';
        cleanupCount += 1;
        continue;
      }

      if (localNote.last_server_updated_at) {
        row.base_updated_at = localNote.last_server_updated_at;
        await db.runAsync(
          'UPDATE mutation_outbox SET base_updated_at = ? WHERE id = ?',
          row.base_updated_at,
          row.id
        );
      } else if (row.operation === 'update' && localNote.deleted_at === null) {
        // Never reached the server and no create remains: push complete local note as a fresh create.
        row.operation = 'create';
        const payload: Record<string, unknown> = {};
        try {
          Object.assign(payload, JSON.parse(row.payload_json) as Record<string, unknown>);
        } catch {
          // Fall back to local row fields below.
        }
        const completePayload = {
          plant_id: payload.plant_id ?? localNote.plant_id,
          title: payload.title !== undefined ? payload.title : localNote.title,
          body: payload.body ?? localNote.body,
          location_text:
            payload.location_text !== undefined
              ? payload.location_text
              : localNote.location_text,
          observed_at:
            payload.observed_at !== undefined ? payload.observed_at : localNote.observed_at,
        };
        row.payload_json = JSON.stringify(completePayload);
        await db.runAsync(
          `UPDATE mutation_outbox SET operation = 'create', payload_json = ? WHERE id = ?`,
          row.payload_json,
          row.id
        );
      } else {
        // Deferred delete (or stale edit on a locally deleted note) for a note that never reached
        // the server: the user's delete intent is fully satisfied by removing the local row.
        await db.runAsync('DELETE FROM mutation_outbox WHERE id = ?', row.id);
        await db.runAsync(
          'DELETE FROM plant_notes_local WHERE id = ? AND user_id = ?',
          row.entity_id,
          userId
        );
        row.status = 'error'; // Exclude from this push batch.
        cleanupCount += 1;
      }
    }

    return { rows: fetched, cleanedUp: cleanupCount > 0 };
  });
  if (cleanedUp) {
    notifyDataChanged();
  }

  const now = Date.now();
  const ready: OutboxItem[] = [];
  for (const row of rows) {
    const item = mapOutboxRow(row);
    if (item.status === 'error' || activeInFlightIds.has(item.id)) continue;
    // Wait until the create for this note acks and rebases this row's base timestamp.
    // (Favorites always use NULL base_updated_at and are never deferred.)
    if (item.entityType === 'note' && item.operation !== 'create' && !item.baseUpdatedAt) {
      continue;
    }
    if (item.status === 'failed') {
      const delay = Math.min(60_000, 2 ** Math.min(item.attemptCount, 6) * 2000);
      if (item.lastAttemptAt !== null && item.lastAttemptAt + delay > now) {
        continue; // Backoff window has not elapsed yet.
      }
    }
    ready.push(item);
    if (ready.length >= limit) break;
  }
  return ready;
}

export async function markOutboxInFlight(
  db: SQLiteDatabase,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  for (const id of ids) activeInFlightIds.add(id);
  const placeholders = ids.map(() => '?').join(', ');
  await runDbTransaction(db, () =>
    db.runAsync(
      `UPDATE mutation_outbox SET status = 'in_flight', last_attempt_at = ? WHERE id IN (${placeholders})`,
      Date.now(),
      ...ids
    )
  );
}

/**
 * Resets specific outbox items from in_flight back to pending (inner helper: call inside a
 * transaction or on its own, never nest runDbTransaction).
 */
export async function resetOutboxItemsToPendingInner(
  db: SQLiteDatabase,
  ids: string[]
): Promise<void> {
  if (ids.length === 0) return;
  for (const id of ids) activeInFlightIds.delete(id);
  const placeholders = ids.map(() => '?').join(', ');
  await db.runAsync(
    `UPDATE mutation_outbox SET status = 'pending' WHERE status = 'in_flight' AND id IN (${placeholders})`,
    ...ids
  );
}

/** Stop tracking ids as actively in flight without changing their current DB status. */
export function releaseOutboxInFlightTracking(ids: string[]): void {
  for (const id of ids) activeInFlightIds.delete(id);
}

export async function removeOutboxByMutationIds(
  db: SQLiteDatabase,
  clientMutationIds: string[]
): Promise<void> {
  if (clientMutationIds.length === 0) return;
  const placeholders = clientMutationIds.map(() => '?').join(', ');
  await db.runAsync(
    `DELETE FROM mutation_outbox WHERE client_mutation_id IN (${placeholders})`,
    ...clientMutationIds
  );
}

export async function markOutboxError(
  db: SQLiteDatabase,
  clientMutationId: string,
  errorMessage: string,
  retryable: boolean
): Promise<void> {
  if (retryable) {
    await db.runAsync(
      `UPDATE mutation_outbox
       SET status = 'failed', attempt_count = attempt_count + 1, last_error = ?, last_attempt_at = ?
       WHERE client_mutation_id = ?`,
      errorMessage.slice(0, 500),
      Date.now(),
      clientMutationId
    );
  } else {
    // Non-retryable per-item errors are not auto-pushed again until the user edits the entity.
    await db.runAsync(
      `UPDATE mutation_outbox
       SET status = 'error', attempt_count = attempt_count + 1, last_error = ?, last_attempt_at = ?
       WHERE client_mutation_id = ?`,
      errorMessage.slice(0, 500),
      Date.now(),
      clientMutationId
    );
    // Surface dependent deferred rows (waiting on a create for the same entity) in Settings too.
    await db.runAsync(
      `UPDATE mutation_outbox
       SET status = 'error', last_error = ?
       WHERE status IN ('pending', 'failed')
         AND operation IN ('update', 'delete') AND base_updated_at IS NULL
         AND (user_id, entity_type, entity_id) = (
           SELECT user_id, entity_type, entity_id FROM mutation_outbox WHERE client_mutation_id = ?
         )`,
      `Depends on a failed create: ${errorMessage}`.slice(0, 500),
      clientMutationId
    );
  }
}

export async function listOutboxForEntity(
  db: SQLiteDatabase,
  userId: string,
  entityType: MutationEntityType,
  entityId: string
): Promise<OutboxItem[]> {
  const rows = await db.getAllAsync<OutboxRow>(
    `SELECT * FROM mutation_outbox
     WHERE user_id = ? AND entity_type = ? AND entity_id = ?
     ORDER BY created_at ASC`,
    userId,
    entityType,
    entityId
  );
  return rows.map(mapOutboxRow);
}

export async function clearOutboxForEntityInner(
  db: SQLiteDatabase,
  userId: string,
  entityType: MutationEntityType,
  entityId: string
): Promise<void> {
  await db.runAsync(
    `DELETE FROM mutation_outbox
     WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'failed', 'error')`,
    userId,
    entityType,
    entityId
  );
}

export async function getOutboxCounts(
  db: SQLiteDatabase,
  userId: string
): Promise<{ pendingCount: number; failedCount: number }> {
  const row = await db.getFirstAsync<{ pending: number; failed: number }>(
    `SELECT
       SUM(CASE WHEN status IN ('pending', 'in_flight') THEN 1 ELSE 0 END) AS pending,
       SUM(CASE WHEN status IN ('failed', 'error') THEN 1 ELSE 0 END) AS failed
     FROM mutation_outbox WHERE user_id = ?`,
    userId
  );
  return {
    pendingCount: Number(row?.pending ?? 0),
    failedCount: Number(row?.failed ?? 0),
  };
}

export async function getOutboxItemById(
  db: SQLiteDatabase,
  userId: string,
  id: string
): Promise<OutboxItem | null> {
  const row = await db.getFirstAsync<OutboxRow>(
    'SELECT * FROM mutation_outbox WHERE user_id = ? AND id = ?',
    userId,
    id
  );
  return row ? mapOutboxRow(row) : null;
}

export async function discardOutboxItem(
  db: SQLiteDatabase,
  userId: string,
  id: string
): Promise<void> {
  await runDbTransaction(db, async () => {
    const item = await db.getFirstAsync<{
      entity_type: string;
      entity_id: string;
      operation: string;
    }>(
      'SELECT entity_type, entity_id, operation FROM mutation_outbox WHERE user_id = ? AND id = ?',
      userId,
      id
    );
    await db.runAsync('DELETE FROM mutation_outbox WHERE user_id = ? AND id = ?', userId, id);

    // Revert discarded favorites and discarded deletes to the last known server state
    // (sync_state = 'synced' with no outbox row keeps pull reconciliation working).
    // Note text from discarded create/update rows intentionally stays on device per the UI copy.
    if (!item) return;
    const now = new Date().toISOString();
    if (item.operation === 'delete') {
      if (item.entity_type === 'note') {
        await db.runAsync(
          `UPDATE plant_notes_local SET deleted_at = NULL, sync_state = 'synced'
           WHERE id = ? AND user_id = ?`,
          item.entity_id,
          userId
        );
      } else if (item.entity_type === 'favorite') {
        await db.runAsync(
          `UPDATE favorites_local SET deleted_at = NULL, sync_state = 'synced'
           WHERE user_id = ? AND plant_id = ?`,
          userId,
          item.entity_id
        );
      }
    } else if (item.entity_type === 'favorite' && item.operation === 'create') {
      // Discarded favorite-create means local favorite is no longer requested; server never
      // confirmed it active, so mark local favorite inactive and synced.
      await db.runAsync(
        `UPDATE favorites_local SET deleted_at = COALESCE(deleted_at, ?), sync_state = 'synced'
         WHERE user_id = ? AND plant_id = ?`,
        now,
        userId,
        item.entity_id
      );
    }
  });
  notifyDataChanged();
}

export async function requeueOutboxItem(
  db: SQLiteDatabase,
  userId: string,
  id: string
): Promise<void> {
  await runDbTransaction(db, async () => {
    const item = await db.getFirstAsync<{
      entity_type: string;
      entity_id: string;
    }>(
      'SELECT entity_type, entity_id FROM mutation_outbox WHERE user_id = ? AND id = ?',
      userId,
      id
    );
    await db.runAsync(
      `UPDATE mutation_outbox
       SET status = 'pending', attempt_count = 0, last_error = NULL
       WHERE user_id = ? AND id = ?`,
      userId,
      id
    );
    if (item) {
      // Retry dependent error rows for the same entity (e.g. deferred edits behind a failed create).
      await db.runAsync(
        `UPDATE mutation_outbox
         SET status = 'pending', attempt_count = 0, last_error = NULL
         WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND status = 'error'`,
        userId,
        item.entity_type,
        item.entity_id
      );
    }
  });
  notifyDataChanged();
}

export async function listProblemOutboxItems(
  db: SQLiteDatabase,
  userId: string,
  limit = 25
): Promise<OutboxItem[]> {
  const rows = await db.getAllAsync<OutboxRow>(
    `SELECT * FROM mutation_outbox
     WHERE user_id = ? AND status IN ('failed', 'error')
     ORDER BY last_attempt_at DESC
     LIMIT ?`,
    userId,
    limit
  );
  return rows.map(mapOutboxRow);
}
