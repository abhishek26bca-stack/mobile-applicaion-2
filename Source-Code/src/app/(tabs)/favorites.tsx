import { useCallback } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PlantCard } from '@/components/plants/PlantCard';
import { AppHeader } from '@/components/ui/AppHeader';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { spacing } from '@/constants/theme';
import { listFavoritesLocal, setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';

export default function FavoritesScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { syncNow, triggerDebouncedSync } = useSync();

  const {
    data: favorites,
    isLoading,
    error,
    reload,
  } = useLiveQuery(
    () => listFavoritesLocal(db, localUserId),
    [localUserId],
    []
  );

  const handleToggle = useCallback(
    async (plantId: string) => {
      await setFavoriteLocal(db, localUserId, plantId, false);
      if (!isGuest) triggerDebouncedSync(1000);
    },
    [db, localUserId, isGuest, triggerDebouncedSync]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Favourites"
        subtitle={`${favorites.length} saved species`}
        showBack={false}
      />
      {!isGuest ? (
        <View style={styles.bannerWrap}>
          <OfflineBanner />
        </View>
      ) : null}
      {isLoading ? (
        <LoadingIndicator label="Loading your favourites…" fullScreen />
      ) : error ? (
        <ErrorState
          title="Could not load favourites"
          message={error.message}
          onRetry={() => {
            void reload();
          }}
        />
      ) : (
        <FlatList
          data={favorites}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={false}
              onRefresh={() => {
                if (isGuest) void reload();
                else void syncNow();
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="heart-outline"
              title="No favourite plants yet"
              message={
                isGuest
                  ? 'Tap the heart on any plant to keep a quick offline list of favourites. Saved privately on this device.'
                  : 'Tap the heart on any plant to keep a quick offline list of your favourites. Favourites sync across your devices when you’re online.'
              }
              actionLabel="Explore plants"
              onAction={() => router.push('/(tabs)/explore')}
            />
          }
          renderItem={({ item }) => (
            <PlantCard
              plant={item}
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  bannerWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
});
