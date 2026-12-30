import type { OutboxItem, SyncCursorMap } from '@/types';
import type { SyncPushItemBody } from '@/types/api';

export function toSyncPushItem(item: OutboxItem): SyncPushItemBody {
  return {
    client_mutation_id: item.clientMutationId,
    entity_type: item.entityType,
    entity_id: item.entityId,
    operation: item.operation,
    base_updated_at: item.baseUpdatedAt,
    payload: item.payload,
  };
}

/** Remove undefined/empty cursors so the backend never receives an empty datetime string. */
export function cleanCursors(cursors: SyncCursorMap): Record<string, string> {
  const result: Record<string, string> = {};
  for (const key of ['plants', 'notes', 'favorites'] as const) {
    const value = cursors[key];
    if (value) result[key] = value;
  }
  return result;
}
