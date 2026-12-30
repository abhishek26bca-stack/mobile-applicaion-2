import { useEffect, useRef } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { NoteCard } from '@/components/notes/NoteCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { colors, radius, spacing } from '@/constants/theme';
import { getFavoriteLocal, setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { listNotesLocal } from '@/db/repositories/notes-repository';
import { getPlantLocal, upsertPlantsFromServer } from '@/db/repositories/plants-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { mapPlantDto } from '@/types/api';
import { fetchPlant } from '@/services/api-client';
import { useSync } from '@/sync/SyncContext';

export default function PlantDetailScreen() {
  const { plantId } = useLocalSearchParams<{ plantId: string }>();
  const router = useRouter();
  const db = useSQLiteContext();
  const { user } = useAuth();
  const { isOnline, triggerDebouncedSync } = useSync();
  const userId = user?.id ?? '';

  const { data: plant, isLoading } = useLiveQuery(
    () => (plantId ? getPlantLocal(db, plantId) : Promise.resolve(null)),
    [plantId],
    null
  );
  const { data: favorite } = useLiveQuery(
    () => (userId && plantId ? getFavoriteLocal(db, userId, plantId) : Promise.resolve(null)),
    [userId, plantId],
    null
  );
  const { data: notes } = useLiveQuery(
    () => (userId && plantId ? listNotesLocal(db, userId, { plantId }) : Promise.resolve([])),
    [userId, plantId],
    []
  );

  const isFavorite = favorite !== null && favorite.deletedAt === null;

  // Deep-link fallback: if plant is not cached locally, fetch it once when online.
  const attemptedFetchRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading || plant || !isOnline || !plantId) return;
    if (attemptedFetchRef.current === plantId) return;
    attemptedFetchRef.current = plantId;
    fetchPlant(plantId)
      .then(async (dto) => {
        await upsertPlantsFromServer(db, [mapPlantDto(dto)]);
      })
      .catch(() => undefined);
  }, [db, isLoading, plant, isOnline, plantId]);

  if (isLoading) {
    return <LoadingScreen label="Loading plant…" />;
  }

  if (!plant) {
    return (
      <View style={styles.center}>
        <EmptyState
          title="Plant not found"
          message={
            isOnline
              ? 'This plant is not available in the catalog (it may have been archived or unpublished).'
              : 'This plant is not in your offline cache yet. Reconnect to download the latest catalog.'
          }
        />
      </View>
    );
  }

  const toggleFavorite = async () => {
    if (!userId) return;
    await setFavoriteLocal(db, userId, plant.id, !isFavorite);
    triggerDebouncedSync(900);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <OfflineBanner />

      <View style={styles.card}>
        <View style={styles.titleRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.commonName}>{plant.commonName}</Text>
            <Text style={styles.scientificName}>{plant.scientificName}</Text>
          </View>
          {!plant.isPublished ? <Badge label="Unpublished" tone="warning" /> : null}
        </View>

        <View style={styles.actionRow}>
          <Button
            label={isFavorite ? '♥ Favorited' : '♡ Add to favorites'}
            variant={isFavorite ? 'primary' : 'secondary'}
            onPress={() => {
              toggleFavorite().catch((err: unknown) => {
                Alert.alert('Error', err instanceof Error ? err.message : 'Try again.');
              });
            }}
          />
          <Button
            label="+ Add note"
            onPress={() =>
              router.push({
                pathname: '/notes/[noteId]',
                params: { noteId: 'new', plantId: plant.id },
              })
            }
          />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Plant facts</Text>
        <Fact label="Family" value={plant.family} />
        <Fact label="Native region" value={plant.nativeRegion} />
        <Fact label="Habitat" value={plant.habitat} />
        <Fact label="Bloom season" value={plant.bloomSeason} />
        {plant.description ? (
          <View style={styles.factBlock}>
            <Text style={styles.factLabel}>About</Text>
            <Text style={styles.description}>{plant.description}</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.notesSection}>
        <View style={styles.notesHeader}>
          <Ionicons name="journal-outline" size={20} color={colors.primaryDark} />
          <Text style={styles.sectionTitle}>Your notes on this plant ({notes.length})</Text>
        </View>
        {notes.length === 0 ? (
          <Text style={styles.mutedText}>
            You haven&apos;t written any notes for this plant yet. Notes are private to your account and
            work offline.
          </Text>
        ) : (
          notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onPress={() =>
                router.push({
                  pathname: '/notes/[noteId]',
                  params: { noteId: note.id },
                })
              }
            />
          ))
        )}
      </View>
    </ScrollView>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={styles.factRow}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  titleBlock: {
    flex: 1,
    gap: 4,
  },
  commonName: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
  },
  scientificName: {
    fontSize: 16,
    fontStyle: 'italic',
    color: colors.primaryDark,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  factRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  factBlock: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  factLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  factValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 14,
    color: colors.text,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  notesSection: {
    gap: spacing.sm,
  },
  notesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  mutedText: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
  },
});
