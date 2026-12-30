import type { SQLiteDatabase } from 'expo-sqlite';

import type { NoteConflict, NoteListItem, PlantNote } from '@/types';
import { mapNoteDto, type NoteDto } from '@/types/api';
import { createUuid } from '@/lib/id';
import { nowIso } from '@/lib/date';
import { isGuestUserId } from '../local-user';
import { notifyDataChanged, runDbTransaction } from '../sqlite';
import { mapConflictRow, mapNoteRow, type NoteRow } from './mappers';
import {
  clearOutboxForEntityInner,
  enqueueMutationInner,
  listOutboxForEntity,
} from './outbox-repository';

export interface SaveNoteInput {
  id?: string;
  plantId: string;
  title?: string | null;
  body: string;
  locationText?: string | null;
  observedAt?: string | null;
}

export interface PulledNoteFields {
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
}

function normalizeOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function notePayloadFromInput(input: SaveNoteInput): Record<string, unknown> {
  return {
    plant_id: input.plantId,
    title: normalizeOptional(input.title),
    body: input.body.trim(),
    location_text: normalizeOptional(input.locationText),
    observed_at: input.observedAt ?? null,
  };
}

export async function listNotesLocal(
  db: SQLiteDatabase,
  userId: string,
  options: { plantId?: string; limit?: number } = {}
): Promise<NoteListItem[]> {
  const clauses = ['n.user_id = ?', 'n.deleted_at IS NULL'];
  const params: (string | number)[] = [userId];
  if (options.plantId) {
    clauses.push('n.plant_id = ?');
    params.push(options.plantId);
  }
  params.push(options.limit ?? 500);

  const rows = await db.getAllAsync<
    NoteRow & { plant_common_name: string | null; plant_scientific_name: string | null }
  >(
    `SELECT n.*, p.common_name AS plant_common_name, p.scientific_name AS plant_scientific_name
     FROM plant_notes_local n
     LEFT JOIN plants_local p ON p.id = n.plant_id
     WHERE ${clauses.join(' AND ')}
     ORDER BY COALESCE(n.observed_at, n.updated_at) DESC, n.updated_at DESC
     LIMIT ?`,
    ...params
  );

  return rows.map((row) => ({
    ...mapNoteRow(row),
    plantCommonName: row.plant_common_name,
    plantScientificName: row.plant_scientific_name,
  }));
}

export async function getNoteLocal(
  db: SQLiteDatabase,
  userId: string,
  noteId: string
): Promise<PlantNote | null> {
  const row = await db.getFirstAsync<NoteRow>(
    'SELECT * FROM plant_notes_local WHERE id = ? AND user_id = ? AND deleted_at IS NULL',
    noteId,
    userId
  );
  return row ? mapNoteRow(row) : null;
}

async function getNoteRowInner(
  db: SQLiteDatabase,
  userId: string,
  noteId: string
): Promise<NoteRow | null> {
  return db.getFirstAsync<NoteRow>(
    'SELECT * FROM plant_notes_local WHERE id = ? AND user_id = ?',
    noteId,
    userId
  );
}

async function insertNewNoteInner(
  db: SQLiteDatabase,
  userId: string,
  noteId: string,
  input: SaveNoteInput,
  createdAtIso: string
): Promise<void> {
  const isGuest = isGuestUserId(userId);
  await db.runAsync(
    `INSERT INTO plant_notes_local (
      id, plant_id, user_id, title, body, location_text, observed_at,
      created_at, updated_at, deleted_at, sync_state, last_server_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL)`,
    noteId,
    input.plantId,
    userId,
    normalizeOptional(input.title),
    input.body.trim(),
    normalizeOptional(input.locationText),
    input.observedAt ?? null,
    createdAtIso,
    createdAtIso,
    isGuest ? 'synced' : 'pending'
  );
  if (!isGuest) {
    await enqueueMutationInner(db, {
      userId,
      entityType: 'note',
      entityId: noteId,
      operation: 'create',
      payload: notePayloadFromInput(input),
      baseUpdatedAt: null,
    });
  }
}

export async function saveNoteLocal(
  db: SQLiteDatabase,
  userId: string,
  input: SaveNoteInput
): Promise<string> {
  if (!input.plantId.trim()) {
    throw new Error('Choose a plant for this note.');
  }
  if (!input.body || !input.body.trim()) {
    throw new Error('Note body cannot be empty.');
  }

  let savedId = input.id ?? createUuid();
  await runDbTransaction(db, async () => {
    const existing = input.id ? await getNoteRowInner(db, userId, input.id) : null;
    const now = nowIso();

    if (existing) {
      if (existing.deleted_at !== null) {
        throw new Error('This note has been deleted.');
      }

      let baseUpdatedAt = existing.last_server_updated_at;
      if (existing.sync_state === 'conflict') {
        // Saving edits directly on a conflicted note means "keep mine", based on latest server version.
        const conflictRow = await db.getFirstAsync<{ server_json: string }>(
          'SELECT server_json FROM note_conflicts WHERE note_id = ? AND user_id = ?',
          existing.id,
          userId
        );
        if (conflictRow) {
          try {
            const serverDto = JSON.parse(conflictRow.server_json) as NoteDto;
            baseUpdatedAt = serverDto.updated_at;
          } catch {
            // Keep previous last_server_updated_at fallback.
          }
        }
        await db.runAsync(
          'DELETE FROM note_conflicts WHERE note_id = ? AND user_id = ?',
          existing.id,
          userId
        );
        await clearOutboxForEntityInner(db, userId, 'note', existing.id);
      }

      const isGuest = isGuestUserId(userId);
      await db.runAsync(
        `UPDATE plant_notes_local
         SET plant_id = ?, title = ?, body = ?, location_text = ?, observed_at = ?,
             updated_at = ?, sync_state = ?
         WHERE id = ? AND user_id = ?`,
        input.plantId,
        normalizeOptional(input.title),
        input.body.trim(),
        normalizeOptional(input.locationText),
        input.observedAt ?? null,
        now,
        isGuest ? 'synced' : 'pending',
        existing.id,
        userId
      );

      if (!isGuest) {
        await enqueueMutationInner(db, {
          userId,
          entityType: 'note',
          entityId: existing.id,
          operation: existing.last_server_updated_at ? 'update' : 'create',
          payload: notePayloadFromInput(input),
          baseUpdatedAt,
        });
      }
      savedId = existing.id;
      return;
    }

    savedId = input.id ?? createUuid();
    await insertNewNoteInner(db, userId, savedId, input, now);
  });

  notifyDataChanged();
  return savedId;
}

export async function deleteNoteLocal(
  db: SQLiteDatabase,
  userId: string,
  noteId: string
): Promise<void> {
  await runDbTransaction(db, async () => {
    const existing = await getNoteRowInner(db, userId, noteId);
    if (!existing || existing.user_id !== userId) return;

    if (isGuestUserId(userId)) {
      await db.runAsync('DELETE FROM note_conflicts WHERE note_id = ? AND user_id = ?', noteId, userId);
      await db.runAsync('DELETE FROM plant_notes_local WHERE id = ? AND user_id = ?', noteId, userId);
      return;
    }

    const outboxForNote = await listOutboxForEntity(db, userId, 'note', noteId);
    const hasPendingCreate = outboxForNote.some(
      (item) =>
        item.operation === 'create' &&
        (item.status === 'pending' || item.status === 'failed' || item.status === 'error')
    );
    const neverSynced = existing.last_server_updated_at === null;

    await db.runAsync(
      'DELETE FROM note_conflicts WHERE note_id = ? AND user_id = ?',
      noteId,
      userId
    );

    if (neverSynced && (hasPendingCreate || outboxForNote.length === 0)) {
      // Never reached the server: remove locally and drop queued create without network push.
      await db.runAsync(
        `DELETE FROM mutation_outbox WHERE user_id = ? AND entity_type = 'note' AND entity_id = ?`,
        userId,
        noteId
      );
      await db.runAsync(
        'DELETE FROM plant_notes_local WHERE id = ? AND user_id = ?',
        noteId,
        userId
      );
      return;
    }

    const now = nowIso();
    await db.runAsync(
      `UPDATE plant_notes_local
       SET deleted_at = ?, updated_at = ?, sync_state = 'pending'
       WHERE id = ? AND user_id = ?`,
      now,
      now,
      noteId,
      userId
    );
    await clearOutboxForEntityInner(db, userId, 'note', noteId);
    await enqueueMutationInner(db, {
      userId,
      entityType: 'note',
      entityId: noteId,
      operation: 'delete',
      payload: {},
      baseUpdatedAt: existing.last_server_updated_at,
    });
  });
  notifyDataChanged();
}

export async function applyNoteFromServerInner(
  db: SQLiteDatabase,
  note: PulledNoteFields,
  syncState: 'synced' | 'pending' = 'synced'
): Promise<void> {
  await db.runAsync(
    `INSERT INTO plant_notes_local (
      id, plant_id, user_id, title, body, location_text, observed_at,
      created_at, updated_at, deleted_at, sync_state, last_server_updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      plant_id = excluded.plant_id,
      title = excluded.title,
      body = excluded.body,
      location_text = excluded.location_text,
      observed_at = excluded.observed_at,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      sync_state = excluded.sync_state,
      last_server_updated_at = excluded.last_server_updated_at`,
    note.id,
    note.plantId,
    note.userId,
    note.title,
    note.body,
    note.locationText,
    note.observedAt,
    note.createdAt,
    note.updatedAt,
    note.deletedAt,
    syncState,
    note.updatedAt
  );
}

export async function applyPulledNotesInner(
  db: SQLiteDatabase,
  userId: string,
  notes: PulledNoteFields[]
): Promise<void> {
  for (const note of notes) {
    if (note.userId !== userId) continue; // Defense-in-depth: never cache another user's note.
    const local = await getNoteRowInner(db, userId, note.id);
    if (local && (local.sync_state === 'pending' || local.sync_state === 'conflict')) {
      // Do not overwrite un-pushed local work; push ack or user resolution reconciles it.
      continue;
    }
    if (note.deletedAt) {
      // Server tombstone: remove synced local row (never cache tombstones for unseen notes).
      if (local) {
        await db.runAsync(
          'DELETE FROM plant_notes_local WHERE id = ? AND user_id = ?',
          note.id,
          userId
        );
      }
      continue;
    }
    await applyNoteFromServerInner(db, note, 'synced');
  }
}

export async function upsertServerNoteDtoInner(
  db: SQLiteDatabase,
  userId: string,
  dto: NoteDto,
  syncState: 'synced' | 'pending' = 'synced'
): Promise<void> {
  if (dto.user_id !== userId) return;
  const mapped = mapNoteDto(dto);
  await applyNoteFromServerInner(db, mapped, syncState);
}

export async function getNoteConflict(
  db: SQLiteDatabase,
  userId: string,
  noteId: string
): Promise<NoteConflict | null> {
  const row = await db.getFirstAsync<{
    note_id: string;
    user_id: string;
    local_json: string;
    server_json: string;
    created_at: string;
  }>(
    'SELECT * FROM note_conflicts WHERE note_id = ? AND user_id = ?',
    noteId,
    userId
  );
  return row ? mapConflictRow(row) : null;
}

export async function recordNoteConflictInner(
  db: SQLiteDatabase,
  userId: string,
  noteId: string,
  serverDto: NoteDto
): Promise<void> {
  const local = await getNoteRowInner(db, userId, noteId);
  if (!local) return;

  await db.runAsync(
    `INSERT INTO note_conflicts (note_id, user_id, local_json, server_json, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(note_id) DO UPDATE SET
       local_json = excluded.local_json,
       server_json = excluded.server_json,
       created_at = excluded.created_at`,
    noteId,
    userId,
    JSON.stringify({
      title: local.title,
      body: local.body,
      location_text: local.location_text,
      observed_at: local.observed_at,
      plant_id: local.plant_id,
      deleted_at: local.deleted_at,
      updated_at: local.updated_at,
    }),
    JSON.stringify(serverDto),
    nowIso()
  );
  await db.runAsync(
    `UPDATE plant_notes_local SET sync_state = 'conflict' WHERE id = ? AND user_id = ?`,
    noteId,
    userId
  );
}

export type ConflictResolution = 'keep-mine' | 'keep-server' | 'keep-both';

export async function resolveNoteConflict(
  db: SQLiteDatabase,
  userId: string,
  noteId: string,
  resolution: ConflictResolution
): Promise<string> {
  let resultId = noteId;
  await runDbTransaction(db, async () => {
    const conflictRow = await db.getFirstAsync<{
      server_json: string;
      local_json: string;
    }>(
      'SELECT server_json, local_json FROM note_conflicts WHERE note_id = ? AND user_id = ?',
      noteId,
      userId
    );
    if (!conflictRow) {
      throw new Error('This conflict has already been resolved.');
    }
    const serverDto = JSON.parse(conflictRow.server_json) as NoteDto;
    const localSnapshot = JSON.parse(conflictRow.local_json) as {
      title: string | null;
      body: string;
      location_text: string | null;
      observed_at: string | null;
      plant_id: string;
      deleted_at?: string | null;
    };
    const local = await getNoteRowInner(db, userId, noteId);

    if (resolution === 'keep-server') {
      await clearOutboxForEntityInner(db, userId, 'note', noteId);
      await upsertServerNoteDtoInner(db, userId, serverDto, 'synced');
      await db.runAsync('DELETE FROM note_conflicts WHERE note_id = ?', noteId);
      resultId = noteId;
      return;
    }

    if (resolution === 'keep-mine') {
      await clearOutboxForEntityInner(db, userId, 'note', noteId);
      // Delete conflicts restore local deleted_at = NULL so the row is reviewable; the snapshot's
      // deleted_at preserves the user's original delete intent.
      const localWantsDelete =
        localSnapshot.deleted_at != null || (local != null && local.deleted_at !== null);
      if (local && localWantsDelete) {
        const now = nowIso();
        await db.runAsync(
          `UPDATE plant_notes_local SET deleted_at = COALESCE(deleted_at, ?), sync_state = 'pending', updated_at = ? WHERE id = ?`,
          now,
          now,
          noteId
        );
        await enqueueMutationInner(db, {
          userId,
          entityType: 'note',
          entityId: noteId,
          operation: 'delete',
          payload: {},
          baseUpdatedAt: serverDto.updated_at,
        });
      } else if (local) {
        await db.runAsync(
          `UPDATE plant_notes_local SET sync_state = 'pending', updated_at = ? WHERE id = ?`,
          nowIso(),
          noteId
        );
        await enqueueMutationInner(db, {
          userId,
          entityType: 'note',
          entityId: noteId,
          operation: 'update',
          payload: {
            plant_id: local.plant_id,
            title: local.title,
            body: local.body,
            location_text: local.location_text,
            observed_at: local.observed_at,
          },
          baseUpdatedAt: serverDto.updated_at,
        });
      }
      await db.runAsync('DELETE FROM note_conflicts WHERE note_id = ?', noteId);
      resultId = noteId;
      return;
    }

    // keep-both: original note adopts server version; local version becomes a new note.
    await clearOutboxForEntityInner(db, userId, 'note', noteId);
    await upsertServerNoteDtoInner(db, userId, serverDto, 'synced');
    await db.runAsync('DELETE FROM note_conflicts WHERE note_id = ?', noteId);

    const newId = createUuid();
    const baseTitle = localSnapshot.title?.trim() || serverDto.title || 'Field note';
    await insertNewNoteInner(
      db,
      userId,
      newId,
      {
        plantId: localSnapshot.plant_id || serverDto.plant_id,
        title: `${baseTitle} (my offline copy)`.slice(0, 200),
        body: localSnapshot.body || 'Recovered offline note',
        locationText: localSnapshot.location_text,
        observedAt: localSnapshot.observed_at,
      },
      nowIso()
    );
    resultId = newId;
  });

  notifyDataChanged();
  return resultId;
}
