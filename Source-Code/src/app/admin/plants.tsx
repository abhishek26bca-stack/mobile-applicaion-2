import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import NetInfo from '@react-native-community/netinfo';

import { EmptyState } from '@/components/feedback/EmptyState';
import { StatusCard } from '@/components/StatusCard';
import { PlantCard } from '@/components/plants/PlantCard';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { colors, spacing } from '@/constants/theme';
import { upsertPlantsFromServer } from '@/db/repositories/plants-repository';
import { adminDeletePlant, fetchPlants } from '@/services/api-client';
import { useSync } from '@/sync/SyncContext';
import { mapPlantDto } from '@/types/api';
import type { Plant } from '@/types';

export default function AdminPlantsScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { isOnline, triggerDebouncedSync } = useSync();

  const [plants, setPlants] = useState<Plant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadPlants = useCallback(async () => {
    try {
      const dtos = await fetchPlants({ limit: 500 });
      const mapped = dtos.map(mapPlantDto).filter((p) => !p.deletedAt);
      setError(null);
      setPlants(mapped);
      // Keep offline catalog cache fresh after admin edits.
      await upsertPlantsFromServer(
        db,
        dtos.map(mapPlantDto)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load plants from the server.');
    } finally {
      setIsLoading(false);
    }
  }, [db]);

  useEffect(() => {
    // NetInfo emits the current connectivity state immediately on subscribe and on changes.
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      if (online) {
        void loadPlants();
      }
    });
    return () => unsubscribe();
  }, [loadPlants]);

  useFocusEffect(
    useCallback(() => {
      if (isOnline) void loadPlants();
    }, [isOnline, loadPlants])
  );

  const filteredPlants = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return plants;
    return plants.filter(
      (p) =>
        p.commonName.toLowerCase().includes(q) ||
        p.scientificName.toLowerCase().includes(q) ||
        (p.nativeRegion ?? '').toLowerCase().includes(q)
    );
  }, [plants, search]);

  const handleRefresh = async () => {
    if (!isOnline) return;
    setRefreshing(true);
    try {
      await loadPlants();
    } finally {
      setRefreshing(false);
    }
  };

  const handleArchive = (plant: Plant) => {
    Alert.alert(
      'Archive this plant?',
      `"${plant.commonName}" will be removed from the public catalog and hidden from non-admin browsing. Existing user notes about it are preserved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive plant',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setError(null);
              try {
                const deletedDto = await adminDeletePlant(plant.id);
                await upsertPlantsFromServer(db, [mapPlantDto(deletedDto)]);
                setPlants((prev) => prev.filter((p) => p.id !== plant.id));
                setInfo(`Archived ${plant.commonName}.`);
                triggerDebouncedSync(500);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not archive plant.');
              }
            })();
          },
        },
      ]
    );
  };

  if (!isOnline) {
    return (
      <View style={styles.offlineContainer}>
        <StatusCard
          tone="warning"
          title="Admin management requires a connection"
          message="Adding, editing, and archiving catalog plants is online-only so everyone sees a consistent catalog. You and your users can still browse cached plants and write private notes offline."
        />
        <Button label="Back to app" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerSection}>
        <Button
          label="+ Add new plant"
          onPress={() => router.push('/admin/plant-form')}
        />
        <TextField
          label=""
          placeholder="Filter catalog…"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />
        {error ? (
          <StatusCard
            tone="error"
            title="Catalog error"
            message={error}
          />
        ) : null}
        {info ? <StatusCard tone="success" title="Done" message={info} /> : null}
      </View>

      <FlatList
        data={filteredPlants}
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
            title={isLoading ? 'Loading catalog…' : 'No plants found'}
            message={
              isLoading
                ? 'Fetching the live catalog from the server.'
                : 'Add your first native plant using the button above.'
            }
          />
        }
        renderItem={({ item }) => (
          <View>
            <PlantCard
              commonName={item.commonName}
              scientificName={item.scientificName}
              family={item.family}
              nativeRegion={item.nativeRegion}
              bloomSeason={item.bloomSeason}
              isPublished={item.isPublished}
              rightActionLabel="Edit"
              onPress={() =>
                router.push({
                  pathname: '/admin/plant-form',
                  params: { plantId: item.id },
                })
              }
            />
            <View style={styles.archiveRow}>
              <Text
                style={styles.archiveLink}
                onPress={() => handleArchive(item)}
                accessibilityRole="button"
              >
                Archive / remove from catalog
              </Text>
            </View>
          </View>
        )}
      />
      {isLoading && plants.length > 0 ? <Text style={styles.loadingHint}>Refreshing…</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  offlineContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.lg,
  },
  headerSection: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  listContent: {
    padding: spacing.lg,
    paddingTop: spacing.md,
    flexGrow: 1,
  },
  archiveRow: {
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  archiveLink: {
    color: colors.danger,
    fontSize: 12,
    fontWeight: '600',
  },
  loadingHint: {
    textAlign: 'center',
    fontSize: 12,
    color: colors.textMuted,
    paddingBottom: spacing.sm,
  },
});
