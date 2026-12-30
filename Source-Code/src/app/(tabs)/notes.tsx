import { useCallback, useMemo, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { NoteCard } from '@/components/notes/NoteCard';
import { AppHeader } from '@/components/ui/AppHeader';
import { Button } from '@/components/ui/Button';
import { FilterChip } from '@/components/ui/FilterChip';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { spacing } from '@/constants/theme';
import { listNotesLocal } from '@/db/repositories/notes-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';

type NoteFilter = 'all' | 'pending' | 'conflict';

export default function NotesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { syncNow, isSyncing } = useSync();

  const [filter, setFilter] = useState<NoteFilter>('all');
  const [refreshing, setRefreshing] = useState(false);

  const {
    data: allNotes,
    isLoading,
    error,
    reload,
  } = useLiveQuery(() => listNotesLocal(db, localUserId), [localUserId], []);

  const notes = useMemo(() => {
    if (isGuest || filter === 'all') return allNotes;
    return allNotes.filter((note) => note.syncState === filter);
  }, [allNotes, filter, isGuest]);

  const conflictCount = allNotes.filter((n) => n.syncState === 'conflict').length;
  const pendingCount = allNotes.filter((n) => n.syncState === 'pending').length;

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (isGuest) await reload();
      else await syncNow();
    } finally {
      setRefreshing(false);
    }
  }, [isGuest, reload, syncNow]);

  const openNewNote = () => {
    router.push({ pathname: '/notes/[noteId]', params: { noteId: 'new' } });
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title="My Notes"
        subtitle={
          isGuest ? 'Saved privately on this device' : 'Private field notes, synced to your account'
        }
        showBack={false}
      />

      <View style={styles.topSection}>
        {!isGuest ? <OfflineBanner /> : null}
        <View style={styles.actionRow}>
          <View style={styles.primaryAction}>
            <Button label="New note" icon="add" onPress={openNewNote} />
          </View>
          {!isGuest ? (
            <Button
              label={isSyncing ? 'Syncing…' : 'Sync'}
              variant="secondary"
              loading={isSyncing}
              onPress={() => {
                void syncNow();
              }}
            />
          ) : null}
        </View>

        {!isGuest ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            <FilterChip
              label={`All (${allNotes.length})`}
              selected={filter === 'all'}
              onPress={() => setFilter('all')}
            />
            <FilterChip
              label={`Pending (${pendingCount})`}
              selected={filter === 'pending'}
              onPress={() => setFilter('pending')}
            />
            <FilterChip
              label={`Review (${conflictCount})`}
              selected={filter === 'conflict'}
              onPress={() => setFilter('conflict')}
            />
          </ScrollView>
        ) : null}
      </View>

      {isLoading ? (
        <LoadingIndicator label="Loading your field notes…" fullScreen />
      ) : error ? (
        <ErrorState
          title="Could not load field notes"
          message={error.message}
          onRetry={() => {
            void reload();
          }}
        />
      ) : (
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
              icon="journal-outline"
              title={
                allNotes.length === 0
                  ? 'No field notes yet'
                  : 'No notes match this filter'
              }
              message={
                allNotes.length === 0
                  ? isGuest
                    ? 'Record what you see blooming, pollinators you spot, or garden observations. Notes stay private on this device and work offline.'
                    : 'Write your first observation from the field. Notes save offline and sync automatically when you reconnect.'
                  : 'Switch back to "All" to see the rest of your notes.'
              }
              actionLabel={allNotes.length === 0 ? 'Write a note' : 'Show all notes'}
              onAction={allNotes.length === 0 ? openNewNote : () => setFilter('all')}
            />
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    gap: spacing.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
  },
  primaryAction: {
    flex: 1,
  },
  chipRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.sm,
    flexGrow: 1,
  },
});
