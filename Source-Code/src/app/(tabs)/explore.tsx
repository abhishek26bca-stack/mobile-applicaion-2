import { useCallback, useState } from 'react';
import { FlatList, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PlantCard } from '@/components/plants/PlantCard';
import { sunlightIconName } from '@/components/plants/sunlight';
import { AppHeader } from '@/components/ui/AppHeader';
import { FilterChip } from '@/components/ui/FilterChip';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { TextField } from '@/components/ui/TextField';
import { spacing } from '@/constants/theme';
import { ensureLocalCatalogSeeded, listPlantsLocal } from '@/db/repositories/plants-repository';
import { setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';
import { SUNLIGHT_CATEGORIES } from '@/types';

export default function ExplorePlantsScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { syncNow, isSyncing, isOnline, triggerDebouncedSync } = useSync();
  const params = useLocalSearchParams<{
    q?: string;
    sunlight?: string;
    t?: string;
  }>();

  const paramQ = typeof params.q === 'string' ? params.q : undefined;
  const paramSunlight = typeof params.sunlight === 'string' ? params.sunlight : undefined;
  const paramNonce = typeof params.t === 'string' ? params.t : undefined;

  // Adjust local filter state when navigation params change (React's recommended
  // render-time state adjustment pattern, avoids cascading effect renders).
  const routeParamKey = `${paramQ ?? ''}|${paramSunlight ?? ''}|${paramNonce ?? ''}`;
  const [prevRouteParamKey, setPrevRouteParamKey] = useState(routeParamKey);
  const [search, setSearch] = useState(paramQ ?? '');
  const [sunlight, setSunlight] = useState<string>(paramSunlight || 'All');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (prevRouteParamKey !== routeParamKey) {
    setPrevRouteParamKey(routeParamKey);
    setSearch(paramQ ?? '');
    setSunlight(paramSunlight || 'All');
  }

  const {
    data: plants,
    isLoading,
    error,
    reload,
  } = useLiveQuery(
    () =>
      listPlantsLocal(db, localUserId, {
        query: search,
        sunlight,
        favoritesOnly,
      }),
    [localUserId, search, sunlight, favoritesOnly],
    []
  );

  const { data: counts } = useLiveQuery(
    async () => {
      const all = await listPlantsLocal(db, localUserId, { limit: 1000 });
      const totals: Record<string, number> = { All: all.length };
      for (const item of all) {
        if (item.sunlight) {
          totals[item.sunlight] = (totals[item.sunlight] ?? 0) + 1;
        }
      }
      return totals;
    },
    [localUserId],
    { All: 0 } as Record<string, number>
  );

  const hasActiveFilters =
    search.trim().length > 0 || sunlight !== 'All' || favoritesOnly;

  const clearFilters = useCallback(() => {
    setSearch('');
    setSunlight('All');
    setFavoritesOnly(false);
  }, []);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      if (isGuest) {
        await ensureLocalCatalogSeeded(db, { force: true });
        await reload();
      } else {
        await syncNow();
      }
    } finally {
      setRefreshing(false);
    }
  }, [db, isGuest, reload, syncNow]);

  const handleToggleFavorite = useCallback(
    async (plantId: string, currentFavorite: boolean) => {
      await setFavoriteLocal(db, localUserId, plantId, !currentFavorite);
      if (!isGuest) triggerDebouncedSync(1000);
    },
    [db, localUserId, isGuest, triggerDebouncedSync]
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Explore Plants"
        subtitle={`${plants.length} of ${counts.All ?? 0} native species`}
        showBack={false}
      />

      <View style={styles.filters}>
        {!isGuest ? <OfflineBanner /> : null}
        <TextField
          label=""
          placeholder="Search common name, scientific name, family…"
          accessibilityLabel="Search plants"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          returnKeyType="search"
          leftIcon="search-outline"
          rightIcon={search ? 'close-circle' : undefined}
          onRightIconPress={() => setSearch('')}
          rightAccessibilityLabel="Clear plant search"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipScrollContent}
          style={styles.chipScroll}
        >
          <FilterChip
            label={`All (${counts.All ?? 0})`}
            selected={sunlight === 'All'}
            onPress={() => setSunlight('All')}
          />
          {SUNLIGHT_CATEGORIES.map((category) => (
            <FilterChip
              key={category}
              label={`${category} (${counts[category] ?? 0})`}
              icon={sunlightIconName(category)}
              selected={sunlight === category}
              onPress={() => setSunlight(category)}
            />
          ))}
        </ScrollView>

        <View style={styles.secondaryRow}>
          <View style={styles.secondaryLeft}>
            <FilterChip
              label="Favourites only"
              icon={favoritesOnly ? 'heart' : 'heart-outline'}
              selected={favoritesOnly}
              onPress={() => setFavoritesOnly((prev) => !prev)}
            />
            {hasActiveFilters ? (
              <FilterChip label="Clear filters" onPress={clearFilters} />
            ) : null}
          </View>
        </View>
      </View>

      {isLoading ? (
        <LoadingIndicator label="Loading native plants…" fullScreen />
      ) : error ? (
        <ErrorState
          title="Could not load plants"
          message={error.message}
          onRetry={() => {
            void reload();
          }}
        />
      ) : (
        <FlatList
          data={plants}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={9}
          refreshControl={
            <RefreshControl
              refreshing={refreshing || isSyncing}
              onRefresh={() => {
                void handleRefresh();
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            hasActiveFilters ? (
              <EmptyState
                icon="search-outline"
                title="No plants match your filters"
                message="Try a different plant name or choose another sunlight category to see more native species."
                actionLabel="Clear filters"
                onAction={clearFilters}
              />
            ) : (
              <EmptyState
                icon="leaf-outline"
                title="No plants in the catalog yet"
                message={
                  isOnline
                    ? 'The local catalog is empty. Pull down to load the bundled native plant collection or sync the online catalog.'
                    : 'You are offline and no plants are cached yet. Reconnect or pull down to load bundled species.'
                }
                actionLabel={isOnline ? 'Reload catalog' : undefined}
                onAction={isOnline ? () => void handleRefresh() : undefined}
              />
            )
          }
          renderItem={({ item }) => (
            <PlantCard
              plant={item}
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
      )}

      {!isLoading && !error && plants.length > 0 ? (
        <View style={[styles.footerBar, { borderTopColor: colors.border, backgroundColor: colors.surface }]}>
          <Text style={[styles.footerText, { color: colors.textMuted }]}>
            {hasActiveFilters
              ? `Filtered to ${plants.length} species`
              : `Showing all ${plants.length} native species`}
          </Text>
          {hasActiveFilters ? (
            <Text
              style={[styles.footerLink, { color: colors.primaryDark }]}
              onPress={clearFilters}
              accessibilityRole="button"
              accessibilityLabel="Reset explore filters"
            >
              Show all
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filters: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.sm + 2,
    paddingBottom: spacing.xs,
  },
  chipScroll: {
    flexGrow: 0,
  },
  chipScrollContent: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  secondaryLeft: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xs,
    paddingBottom: spacing.lg,
    flexGrow: 1,
  },
  footerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
  },
  footerText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerLink: {
    fontSize: 12,
    fontWeight: '700',
  },
});
