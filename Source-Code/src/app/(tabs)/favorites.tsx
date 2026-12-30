import { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PlantCard } from '@/components/plants/PlantCard';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { listFavoritesLocal, setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';

export default function FavoritesScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { user } = useAuth();
  const { syncNow, triggerDebouncedSync } = useSync();
  const userId = user?.id ?? '';

  const { data: favorites, isLoading } = useLiveQuery(
    () => (userId ? listFavoritesLocal(db, userId) : Promise.resolve([])),
    [userId],
    []
  );

  const handleToggle = useCallback(
    async (plantId: string) => {
      if (!userId) return;
      await setFavoriteLocal(db, userId, plantId, false);
      triggerDebouncedSync(1000);
    },
    [db, userId, triggerDebouncedSync]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <OfflineBanner />
      </View>
      <FlatList
        data={favorites}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={false}
            onRefresh={() => {
              void syncNow();
            }}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title={isLoading ? 'Loading favorites…' : 'No favorite plants yet'}
            message="Tap the heart on any plant to keep a quick offline list of your favorites. Favorites sync across your devices when you're online."
          >
            <Button
              label="Browse plants"
              onPress={() => router.push('/(tabs)/plants')}
            />
          </EmptyState>
        }
        renderItem={({ item }) => (
          <PlantCard
            commonName={item.commonName}
            scientificName={item.scientificName}
            family={item.family}
            nativeRegion={item.nativeRegion}
            bloomSeason={item.bloomSeason}
            isFavorite
            noteCount={item.noteCount}
            onPress={() =>
              router.push({
                pathname: '/plants/[plantId]',
                params: { plantId: item.id },
              })
            }
            onToggleFavorite={() => {
              void handleToggle(item.id);
            }}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.xs,
    flexGrow: 1,
  },
});
