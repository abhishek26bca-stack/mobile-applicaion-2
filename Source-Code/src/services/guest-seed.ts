import type { SQLiteDatabase } from 'expo-sqlite';

import { LOCAL_GUEST_USER_ID } from '@/db/local-user';
import { notifyDataChanged } from '@/db/sqlite';
import { setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { saveNoteLocal } from '@/db/repositories/notes-repository';

const GUEST_SAMPLES_KEY = 'guest_samples_seeded_v1';

/**
 * Seeds a handful of realistic starter favorites and field notes into the local-only
 * guest namespace on very first launch so Favourites and My Notes feel alive.
 * All rows stay local (sync_state = 'synced', zero outbox entries).
 */
export async function ensureGuestSampleData(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ value: string }>(
    `SELECT value FROM sync_state WHERE user_id = ? AND key = ?`,
    LOCAL_GUEST_USER_ID,
    GUEST_SAMPLES_KEY
  );
  if (row?.value === '1') return;

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  // Featured species IDs from the curated catalog:
  // 0001 Purple Coneflower, 0003 Butterfly Weed, 0026 Cardinal Flower
  const purpleConeflowerId = '10000000-0000-4000-8000-000000000001';
  const butterflyWeedId = '10000000-0000-4000-8000-000000000003';
  const cardinalFlowerId = '10000000-0000-4000-8000-000000000026';

  await setFavoriteLocal(db, LOCAL_GUEST_USER_ID, purpleConeflowerId, true);
  await setFavoriteLocal(db, LOCAL_GUEST_USER_ID, butterflyWeedId, true);
  await setFavoriteLocal(db, LOCAL_GUEST_USER_ID, cardinalFlowerId, true);

  await saveNoteLocal(db, LOCAL_GUEST_USER_ID, {
    plantId: purpleConeflowerId,
    title: 'First blooms opening along the sunny border',
    body: 'Counted fourteen fresh purple flower heads this morning. Bumblebees were working the central cones before 9 am. The well-drained loam bed seems to suit them — sturdy stems, no staking needed.',
    locationText: 'Backyard pollinator bed (south fence)',
    observedAt: new Date(now - 2 * dayMs).toISOString(),
  });

  await saveNoteLocal(db, LOCAL_GUEST_USER_ID, {
    plantId: butterflyWeedId,
    title: 'Monarch caterpillar sighting!',
    body: 'Found a late-instar monarch caterpillar munching the upper leaves on the third plant from the path. Orange flower umbels still going strong despite the dry week.',
    locationText: 'Community prairie plot, north row',
    observedAt: new Date(now - 4 * dayMs).toISOString(),
  });

  await saveNoteLocal(db, LOCAL_GUEST_USER_ID, {
    plantId: cardinalFlowerId,
    title: 'Hummingbird working the creek bank',
    body: 'A ruby-throated hummingbird visited every scarlet spike along the shaded creek edge. Plants in the moist leaf-mould soil look far lusher than last year.',
    locationText: 'Willow Creek trail, bend by the footbridge',
    observedAt: new Date(now - 6 * dayMs).toISOString(),
  });

  await db.runAsync(
    `INSERT INTO sync_state (user_id, key, value) VALUES (?, ?, '1')
     ON CONFLICT(user_id, key) DO UPDATE SET value = '1'`,
    LOCAL_GUEST_USER_ID,
    GUEST_SAMPLES_KEY
  );
  notifyDataChanged();
}
