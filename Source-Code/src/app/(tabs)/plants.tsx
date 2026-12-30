import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PlantCard } from '@/components/plants/PlantCard';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { colors, radius, spacing } from '@/constants/theme';
import { listPlantsLocal } from '@/db/repositories/plants-repository';
import { setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';

export default function PlantsScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { user, role } = useAuth();
  const { syncNow, isSyncing, isOnline, triggerDebouncedSync } = useSync();
  const userId = user?.id ?? '';

  const [search, setSearch] = useState('');
  const [region, setRegion] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const { data: plants, isLoading } = useLiveQuery(
    () =>
      userId
        ? listPlantsLocal(db, userId, {
            query: search,
            region,
            favoritesOnly,
            includeUnpublished: role === 'admin',
          })
        : Promise.resolve([]),
    [userId, search, region, favoritesOnly, role],
    []
  );

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await syncNow();
    } finally {
      setRefreshing(false);
    }
  }, [syncNow]);

  const handleToggleFavorite = useCallback(
    async (plantId: string, currentFavorite: boolean) => {
      if (!userId) return;
      await setFavoriteLocal(db, userId, plantId, !currentFavorite);
      triggerDebouncedSync(1000);
    },
    [db, userId, triggerDebouncedSync]
  );

  return (
    <View style={styles.container}>
      <View style={styles.filters}>
        <OfflineBanner />
        <TextField
          label=""
          placeholder="Search common name, scientific name, family…"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          returnKeyType="search"
        />
        <TextField
          label=""
          placeholder="Filter by native region (optional)"
          value={region}
          onChangeText={setRegion}
          returnKeyType="search"
        />
        <View style={styles.chipRow}>
          <Pressable
            onPress={() => setFavoritesOnly((prev) => !prev)}
            style={[styles.chip, favoritesOnly && styles.chipActive]}
          >
            <Text style={[styles.chipText, favoritesOnly && styles.chipTextActive]}>
              {favoritesOnly ? '♥ Favorites only' : '♡ Favorites only'}
            </Text>
          </Pressable>
          {search || region || favoritesOnly ? (
            <Pressable
              onPress={() => {
                setSearch('');
                setRegion('');
                setFavoritesOnly(false);
              }}
              style={styles.chip}
            >
              <Text style={styles.chipText}>Clear filters</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={plants}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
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
            title={isLoading ? 'Loading plants…' : 'No plants to show yet'}
            message={
              isLoading
                ? 'Reading your offline plant catalog.'
                : plants.length === 0 && !search && !region && !favoritesOnly
                  ? isOnline
                    ? 'Your local catalog is empty. Pull to refresh or tap below to download native plants for offline browsing.'
                    : 'You are offline and no plants are cached yet. Connect to the internet once to download the catalog.'
                  : 'No plants match your current search or filters.'
            }
          >
            {plants.length === 0 && !search && !region && !favoritesOnly && isOnline ? (
              <Button
                label="Download plant catalog"
                onPress={() => {
                  void syncNow();
                }}
                loading={isSyncing}
              />
            ) : null}
          </EmptyState>
        }
        renderItem={({ item }) => (
          <PlantCard
            commonName={item.commonName}
            scientificName={item.scientificName}
            family={item.family}
            nativeRegion={item.nativeRegion}
            bloomSeason={item.bloomSeason}
            isFavorite={item.isFavorite}
            noteCount={item.noteCount}
            isPublished={item.isPublished}
            onPress={() =>
              router.push({
                pathname: '/plants/[plantId]',
                params: { plantId: item.id },
              })
            }
            onToggleFavorite={() => {
              void handleToggleFavorite(item.id, item.isFavorite);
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
  filters: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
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
    paddingTop: spacing.sm,
    flexGrow: 1,
  },
});
