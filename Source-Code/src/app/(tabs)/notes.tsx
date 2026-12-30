import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { NoteCard } from '@/components/notes/NoteCard';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { listNotesLocal } from '@/db/repositories/notes-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';

type NoteFilter = 'all' | 'pending' | 'conflict';

export default function NotesScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { user } = useAuth();
  const { syncNow, isSyncing } = useSync();
  const userId = user?.id ?? '';

  const [filter, setFilter] = useState<NoteFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const { data: allNotes, isLoading } = useLiveQuery(
    () => (userId ? listNotesLocal(db, userId) : Promise.resolve([])),
    [userId],
    []
  );

  const notes = useMemo(() => {
    if (filter === 'all') return allNotes;
    return allNotes.filter((note) => note.syncState === filter);
  }, [allNotes, filter]);

  const conflictCount = allNotes.filter((n) => n.syncState === 'conflict').length;
  const pendingCount = allNotes.filter((n) => n.syncState === 'pending').length;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }, [syncNow]);

  return (
    <View style={styles.container}>
      <View style={styles.topSection}>
        <OfflineBanner />
        <View style={styles.actionRow}>
          <Button
            label="+ New note"
            onPress={() =>
              router.push({ pathname: '/notes/[noteId]', params: { noteId: 'new' } })
            }
          />
          <Button
            label={isSyncing ? 'Syncing…' : 'Sync'}
            variant="secondary"
            loading={isSyncing}
            onPress={() => {
              void syncNow();
            }}
          />
        </View>
        <View style={styles.chipRow}>
          <FilterChip
            label={`All (${allNotes.length})`}
            active={filter === 'all'}
            onPress={() => setFilter('all')}
          />
          <FilterChip
            label={`Pending (${pendingCount})`}
            active={filter === 'pending'}
            onPress={() => setFilter('pending')}
          />
          <FilterChip
            label={`Review (${conflictCount})`}
            active={filter === 'conflict'}
            onPress={() => setFilter('conflict')}
          />
        </View>
      </View>

      <FlatList
        data={notes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title={
              isLoading
                ? 'Loading notes…'
                : allNotes.length === 0
                  ? 'No field notes yet'
                  : 'No notes match this filter'
            }
            message={
              allNotes.length === 0
                ? 'Write your first observation from the field. Notes save offline and sync automatically when you reconnect.'
                : 'Switch back to "All" to see the rest of your notes.'
            }
          >
            {allNotes.length === 0 ? (
              <Button
                label="Write a note"
                onPress={() =>
                  router.push({ pathname: '/notes/[noteId]', params: { noteId: 'new' } })
                }
              />
            ) : null}
          </EmptyState>
        }
        renderItem={({ item }) => (
          <NoteCard
            note={item}
            onPress={() => {
              router.push({
                pathname: '/notes/[noteId]',
                params: { noteId: item.id },
              });
            }}
          />
        )}
      />
    </View>
  );
}

function FilterChip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    justifyContent: 'space-between',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  chipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
  },
  chipTextActive: {
    color: colors.primaryDark,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    flexGrow: 1,
  },
});
