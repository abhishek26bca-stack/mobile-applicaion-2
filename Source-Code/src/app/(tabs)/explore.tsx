import { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { PlantCard } from '@/components/plants/PlantCard';
import { PlantFilterModal } from '@/components/plants/PlantFilterModal';
import { sunlightIconName } from '@/components/plants/sunlight';
import { AppHeader } from '@/components/ui/AppHeader';
import { FilterChip } from '@/components/ui/FilterChip';
import { LoadingIndicator } from '@/components/ui/LoadingIndicator';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import {
  SUNLIGHT_FILTER_OPTIONS,
  countActiveFilterSelections,
  createEmptyFilterSelection,
  normalizeSunlightFilter,
  toggleInList,
  type PlantFilterSelection,
  type SunlightFilter,
} from '@/data/plant-filters';
import { ensureLocalCatalogSeeded, listPlantsLocal } from '@/db/repositories/plants-repository';
import { setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';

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

  const initialSunlight = normalizeSunlightFilter(paramSunlight);
  const initialSelection = (): PlantFilterSelection => ({
    ...createEmptyFilterSelection(),
    sunlights: initialSunlight ? [initialSunlight] : [],
  });

  // Adjust local filter state when navigation params change (render-time adjustment
  // avoids cascading effects and keeps URL-driven shortcuts in sync).
  const routeParamKey = `${paramQ ?? ''}|${paramSunlight ?? ''}|${paramNonce ?? ''}`;
  const [prevRouteParamKey, setPrevRouteParamKey] = useState(routeParamKey);
  const [search, setSearch] = useState(paramQ ?? '');
  const [applied, setApplied] = useState<PlantFilterSelection>(initialSelection);
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  if (prevRouteParamKey !== routeParamKey) {
    const nextSunlight = normalizeSunlightFilter(paramSunlight);
    setPrevRouteParamKey(routeParamKey);
    setSearch(paramQ ?? '');
    setApplied({
      ...createEmptyFilterSelection(),
      sunlights: nextSunlight ? [nextSunlight] : [],
    });
    setFilterModalOpen(false);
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
        sunlights: applied.sunlights,
        soilTypes: applied.soilTypes,
        waterNeeds: applied.waterNeeds,
        environments: applied.environments,
        favoritesOnly: applied.favoritesOnly,
        limit: 1000,
      }),
    [localUserId, search, applied],
    [],
    { keepPreviousData: true }
  );

  const { data: basePlants } = useLiveQuery(
    () => listPlantsLocal(db, localUserId, { limit: 2000 }),
    [localUserId],
    [],
    { keepPreviousData: true }
  );

  const totalCount = basePlants.length;
  const sunlightCounts: Record<SunlightFilter, number> = {
    'Full sun': 0,
    'Partial shade': 0,
    'Full shade': 0,
  };
  for (const item of basePlants) {
    const norm = normalizeSunlightFilter(item.sunlight);
    if (norm) sunlightCounts[norm] += 1;
  }

  const activeFilterCount = countActiveFilterSelections(applied);
  const hasActiveFilters = activeFilterCount > 0 || search.trim().length > 0;
  const hasFacetFilters =
    applied.soilTypes.length > 0 ||
    applied.waterNeeds.length > 0 ||
    applied.environments.length > 0;

  const clearAllFilters = useCallback(() => {
    setSearch('');
    setApplied(createEmptyFilterSelection());
  }, []);

  const applyModalFilters = useCallback((next: PlantFilterSelection) => {
    setApplied({
      sunlights: [...next.sunlights],
      soilTypes: [...next.soilTypes],
      waterNeeds: [...next.waterNeeds],
      environments: [...next.environments],
      favoritesOnly: next.favoritesOnly,
    });
    setFilterModalOpen(false);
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

  const emptyMessage = (() => {
    const trimmed = search.trim();
    if (trimmed && activeFilterCount > 0) {
      return `No native plants match “${trimmed}” combined with the selected filters. Clear search or remove a filter to broaden results.`;
    }
    if (trimmed) {
      return `No native plants match “${trimmed}”. Search by a different common name or scientific name, or clear your search.`;
    }
    return 'No native species match all of the selected filters together. Try removing one filter or clearing all filters.';
  })();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Explore Plants"
        subtitle={`${plants.length} of ${totalCount} native species`}
        showBack={false}
      />

      <View style={styles.filters}>
        {!isGuest ? <OfflineBanner /> : null}
        <TextField
          label=""
          placeholder="Search common or scientific name…"
          accessibilityLabel="Search plants"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          leftIcon="search-outline"
          rightIcon={search.length > 0 ? 'close-circle' : undefined}
          onRightIconPress={() => setSearch('')}
          rightAccessibilityLabel="Clear plant search"
        />

        <View style={styles.toolbarRow}>
          <Pressable
            onPress={() => setFilterModalOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="Filters"
            style={({ pressed }) => [
              styles.filtersButton,
              {
                backgroundColor: activeFilterCount > 0 ? colors.primary : colors.surface,
                borderColor: activeFilterCount > 0 ? colors.primary : colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={16}
              color={activeFilterCount > 0 ? colors.onPrimary : colors.primaryDark}
            />
            <Text
              style={[
                styles.filtersButtonText,
                { color: activeFilterCount > 0 ? colors.onPrimary : colors.text },
              ]}
            >
              Filters
            </Text>
            {activeFilterCount > 0 ? (
              <View style={[styles.countBadge, { backgroundColor: colors.onPrimary }]}>
                <Text style={[styles.countBadgeText, { color: colors.primary }]}>
                  {activeFilterCount}
                </Text>
              </View>
            ) : null}
          </Pressable>

          <FilterChip
            label="Favourites only"
            icon={applied.favoritesOnly ? 'heart' : 'heart-outline'}
            selected={applied.favoritesOnly}
            onPress={() =>
              setApplied((prev) => ({ ...prev, favoritesOnly: !prev.favoritesOnly }))
            }
          />

          {hasActiveFilters ? (
            <Pressable
              onPress={clearAllFilters}
              accessibilityRole="button"
              accessibilityLabel="Clear all filters"
              style={({ pressed }) => [
                styles.clearAllButton,
                { borderColor: colors.border, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Ionicons name="close-outline" size={15} color={colors.primaryDark} />
              <Text style={[styles.clearAllText, { color: colors.primaryDark }]}>Clear all</Text>
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipScrollContent}
          style={styles.chipScroll}
        >
          <FilterChip
            label={`All (${totalCount})`}
            selected={applied.sunlights.length === 0}
            onPress={() => setApplied((prev) => ({ ...prev, sunlights: [] }))}
          />
          {SUNLIGHT_FILTER_OPTIONS.map((option) => (
            <FilterChip
              key={option.value}
              label={`${option.label} (${sunlightCounts[option.value]})`}
              icon={sunlightIconName(option.value)}
              selected={applied.sunlights.includes(option.value)}
              onPress={() =>
                setApplied((prev) => ({
                  ...prev,
                  sunlights: toggleInList(prev.sunlights, option.value),
                }))
              }
            />
          ))}
        </ScrollView>

        {hasFacetFilters ? (
          <View style={styles.activeChipsWrap}>
            {applied.soilTypes.map((soil) => (
              <FilterChip
                key={`soil-${soil}`}
                label={`Soil: ${soil}`}
                icon="close-outline"
                onPress={() =>
                  setApplied((prev) => ({
                    ...prev,
                    soilTypes: prev.soilTypes.filter((item) => item !== soil),
                  }))
                }
              />
            ))}
            {applied.waterNeeds.map((water) => (
              <FilterChip
                key={`water-${water}`}
                label={`Water: ${water}`}
                icon="close-outline"
                onPress={() =>
                  setApplied((prev) => ({
                    ...prev,
                    waterNeeds: prev.waterNeeds.filter((item) => item !== water),
                  }))
                }
              />
            ))}
            {applied.environments.map((env) => (
              <FilterChip
                key={`env-${env}`}
                label={`Habitat: ${env}`}
                icon="close-outline"
                onPress={() =>
                  setApplied((prev) => ({
                    ...prev,
                    environments: prev.environments.filter((item) => item !== env),
                  }))
                }
              />
            ))}
          </View>
        ) : null}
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
          keyboardDismissMode="on-drag"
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
                title="No plants found"
                message={emptyMessage}
                actionLabel="Clear all filters"
                onAction={clearAllFilters}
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
        <View
          style={[
            styles.footerBar,
            { borderTopColor: colors.border, backgroundColor: colors.surface },
          ]}
        >
          <Text style={[styles.footerText, { color: colors.textMuted }]}>
            {hasActiveFilters
              ? `Filtered to ${plants.length} species`
              : `Showing all ${plants.length} native species`}
          </Text>
          {hasActiveFilters ? (
            <Text
              style={[styles.footerLink, { color: colors.primaryDark }]}
              onPress={clearAllFilters}
              accessibilityRole="button"
              accessibilityLabel="Reset explore filters"
            >
              Clear all
            </Text>
          ) : null}
        </View>
      ) : null}

      {filterModalOpen ? (
        <PlantFilterModal
          visible
          initialSelection={applied}
          basePlants={basePlants}
          searchQuery={search}
          onClose={() => setFilterModalOpen(false)}
          onApply={applyModalFilters}
        />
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
    gap: spacing.sm,
    paddingBottom: spacing.xs,
  },
  toolbarRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  filtersButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
  },
  filtersButtonText: {
    fontSize: 13,
    fontWeight: '700',
  },
  countBadge: {
    minWidth: 20,
    height: 20,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  clearAllButton: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
  },
  clearAllText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  chipScroll: {
    flexGrow: 0,
  },
  chipScrollContent: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  activeChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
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
