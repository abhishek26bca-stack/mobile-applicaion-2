import { useCallback, useEffect, useRef } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/feedback/EmptyState';
import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { OfflineBanner } from '@/components/feedback/OfflineBanner';
import { NoteCard } from '@/components/notes/NoteCard';
import { PlantImage } from '@/components/plants/PlantImage';
import { sunlightIconName } from '@/components/plants/sunlight';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { radius, spacing } from '@/constants/theme';
import {
  getMatchingEnvironments,
  getSunlightFilterLabel,
} from '@/data/plant-filters';
import { getFavoriteLocal, setFavoriteLocal } from '@/db/repositories/favorites-repository';
import { listNotesLocal } from '@/db/repositories/notes-repository';
import { getPlantLocal, upsertPlantsFromServer } from '@/db/repositories/plants-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { mapPlantDto } from '@/types/api';
import { fetchPlant } from '@/services/api-client';
import { recordRecentlyViewed } from '@/services/recently-viewed';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export default function PlantDetailScreen() {
  const { plantId } = useLocalSearchParams<{ plantId: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { isOnline, triggerDebouncedSync } = useSync();

  const { data: plant, isLoading } = useLiveQuery(
    () => (plantId ? getPlantLocal(db, plantId) : Promise.resolve(null)),
    [plantId],
    null
  );
  const { data: favorite } = useLiveQuery(
    () =>
      plantId
        ? getFavoriteLocal(db, localUserId, plantId)
        : Promise.resolve(null),
    [localUserId, plantId],
    null
  );
  const { data: notes } = useLiveQuery(
    () => (plantId ? listNotesLocal(db, localUserId, { plantId }) : Promise.resolve([])),
    [localUserId, plantId],
    []
  );

  const isFavorite = favorite !== null && favorite.deletedAt === null;
  const environmentTags = plant ? getMatchingEnvironments(plant.habitat) : [];

  useEffect(() => {
    if (plant?.id) {
      void recordRecentlyViewed(plant.id);
    }
  }, [plant?.id]);

  const goBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/explore');
    }
  }, [router]);

  // Deep-link fallback for signed-in users: fetch uncached server plants once when online.
  const attemptedFetchRef = useRef<string | null>(null);
  useEffect(() => {
    if (isLoading || plant || !isOnline || !plantId || isGuest) return;
    if (attemptedFetchRef.current === plantId) return;
    attemptedFetchRef.current = plantId;
    fetchPlant(plantId)
      .then(async (dto) => {
        await upsertPlantsFromServer(db, [mapPlantDto(dto)]);
      })
      .catch(() => undefined);
  }, [db, isLoading, plant, isOnline, plantId, isGuest]);

  const toggleFavorite = useCallback(async () => {
    if (!plantId) return;
    await setFavoriteLocal(db, localUserId, plantId, !isFavorite);
    if (!isGuest) triggerDebouncedSync(900);
  }, [db, localUserId, plantId, isFavorite, isGuest, triggerDebouncedSync]);

  const openNewNote = useCallback(() => {
    if (!plant) return;
    router.push({
      pathname: '/notes/[noteId]',
      params: { noteId: 'new', plantId: plant.id },
    });
  }, [router, plant]);

  if (isLoading) {
    return <LoadingScreen label="Loading plant…" />;
  }

  if (!plant) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="leaf-outline"
          title="Plant not found"
          message={
            isOnline
              ? 'This plant is not available in the catalog (it may have been archived or unpublished).'
              : 'This plant is not in your offline catalog yet.'
          }
          actionLabel="Back to plants"
          onAction={goBack}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.heroWrap, { backgroundColor: colors.primarySoft }]}>
          <PlantImage
            plantId={plant.id}
            imageUrl={plant.imageUrl}
            style={styles.heroImage}
            borderRadius={0}
            iconSize={72}
            accessibilityLabel={`Photograph of ${plant.commonName}`}
          />
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            style={({ pressed }) => [
              styles.backFloating,
              {
                top: insets.top + spacing.sm,
                backgroundColor: 'rgba(20, 32, 25, 0.68)',
                opacity: pressed ? 0.8 : 1,
              },
            ]}
          >
            <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
          </Pressable>
        </View>

        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.background },
          ]}
        >
          <View style={styles.titleBlock}>
            <View style={styles.badgeRow}>
              {plant.sunlight ? (
                <Badge
                  label={getSunlightFilterLabel(plant.sunlight) ?? plant.sunlight}
                  tone="success"
                  icon={sunlightIconName(plant.sunlight)}
                />
              ) : null}
              {plant.family ? <Badge label={plant.family} tone="neutral" /> : null}
              {!plant.isPublished ? <Badge label="Unpublished" tone="warning" /> : null}
            </View>
            <Text style={[styles.commonName, { color: colors.text }]}>
              {plant.commonName}
            </Text>
            <Text style={[styles.scientificName, { color: colors.primaryDark }]}>
              {plant.scientificName}
            </Text>
          </View>

          {!isGuest ? (
            <View style={styles.bannerPad}>
              <OfflineBanner />
            </View>
          ) : null}

          <View style={styles.actionRow}>
            <View style={styles.actionButton}>
              <Button
                label={isFavorite ? 'Favourited' : 'Favourite'}
                accessibilityLabel={
                  isFavorite ? 'Remove from favourites' : 'Add to favourites'
                }
                variant={isFavorite ? 'primary' : 'secondary'}
                icon={isFavorite ? 'heart' : 'heart-outline'}
                onPress={() => {
                  toggleFavorite().catch((err: unknown) => {
                    Alert.alert('Error', err instanceof Error ? err.message : 'Try again.');
                  });
                }}
              />
            </View>
            <View style={styles.actionButton}>
              <Button
                label="Personal note"
                accessibilityLabel="Add personal note"
                icon="journal-outline"
                variant="secondary"
                onPress={openNewNote}
              />
            </View>
          </View>

          <Card variant="outlined" contentStyle={styles.cardContent}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Description</Text>
            <Text style={[styles.description, { color: colors.text }]}>
              {plant.description || 'No description available for this species yet.'}
            </Text>
          </Card>

          <Card variant="outlined" contentStyle={styles.requirementsContent}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="sparkles-outline" size={19} color={colors.primaryDark} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Growing requirements
              </Text>
            </View>
            <RequirementRow
              icon={sunlightIconName(plant.sunlight)}
              label="Sunlight requirements"
              value={getSunlightFilterLabel(plant.sunlight) || plant.sunlight || 'Not specified'}
            />
            <RowDivider />
            <RequirementRow
              icon="earth-outline"
              label="Soil conditions"
              value={plant.soil || 'Not specified'}
            />
            <RowDivider />
            <RequirementRow
              icon="water-outline"
              label="Water requirements"
              value={plant.water || 'Not specified'}
            />
            <RowDivider />
            <RequirementRow
              icon="map-outline"
              label="Growing environment"
              value={plant.habitat || 'Not specified'}
            />
          </Card>

          <Card variant="soft" contentStyle={styles.cardContent}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="leaf-outline" size={19} color={colors.primaryDark} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Growing conditions
              </Text>
            </View>
            <Text style={[styles.description, { color: colors.text }]}>
              {plant.growingConditions ||
                'Provide well-matched sunlight and moisture conditions described above.'}
            </Text>
          </Card>

          <Card variant="outlined" contentStyle={styles.cardContent}>
            <View style={styles.cardTitleRow}>
              <Ionicons name="information-circle-outline" size={19} color={colors.primaryDark} />
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Additional information
              </Text>
            </View>
            <Fact label="Family" value={plant.family || 'Not specified'} />
            <Fact label="Native region" value={plant.nativeRegion || 'Not specified'} />
            <Fact label="Bloom season" value={plant.bloomSeason || 'Not specified'} />
            {environmentTags.length > 0 ? (
              <View style={styles.tagSection}>
                <Text style={[styles.factLabel, { color: colors.textMuted }]}>
                  Habitat types
                </Text>
                <View style={styles.tagWrap}>
                  {environmentTags.map((tag) => (
                    <Badge key={tag} label={tag} tone="success" icon="leaf-outline" />
                  ))}
                </View>
              </View>
            ) : null}
          </Card>

          <View style={styles.notesSection}>
            <View style={styles.notesHeaderRow}>
              <View style={styles.cardTitleRow}>
                <Ionicons name="journal-outline" size={20} color={colors.primaryDark} />
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Personal notes ({notes.length})
                </Text>
              </View>
              <Text
                style={[styles.addNoteLink, { color: colors.primaryDark }]}
                onPress={openNewNote}
                accessibilityRole="button"
                accessibilityLabel="Write a note for this plant"
              >
                + Add
              </Text>
            </View>
            <Text style={[styles.mutedText, { color: colors.textMuted }]}>
              {isGuest
                ? 'Saved privately on this device.'
                : 'Private to your account and available offline.'}
            </Text>
            {notes.length === 0 ? (
              <Card variant="outlined" contentStyle={styles.emptyNotesCard}>
                <Text style={[styles.mutedText, { color: colors.textMuted }]}>
                  You haven’t written any field notes for this plant yet. Record bloom dates,
                  pollinators, or where you spotted it.
                </Text>
              </Card>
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
        </View>
      </ScrollView>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string | null }) {
  const { colors } = useTheme();
  if (!value) return null;
  return (
    <View style={styles.factRow}>
      <Text style={[styles.factLabel, { color: colors.textMuted }]}>{label}</Text>
      <Text style={[styles.factValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

function RequirementRow({
  icon,
  label,
  value,
}: {
  icon: IoniconName;
  label: string;
  value: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.requirementRow}>
      <View style={[styles.careIconCircle, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.requirementTextWrap}>
        <Text style={[styles.careLabel, { color: colors.textMuted }]}>{label}</Text>
        <Text style={[styles.careValue, { color: colors.text }]}>{value}</Text>
      </View>
    </View>
  );
}

function RowDivider() {
  const { colors } = useTheme();
  return <View style={[styles.factDivider, { borderTopColor: colors.border }]} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  heroWrap: {
    height: 280,
    position: 'relative',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  backFloating: {
    position: 'absolute',
    left: spacing.lg,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheet: {
    marginTop: -spacing.xl,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  titleBlock: {
    gap: spacing.xs + 2,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  commonName: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  scientificName: {
    fontSize: 16,
    fontStyle: 'italic',
    fontWeight: '500',
  },
  bannerPad: {
    marginBottom: -spacing.xs,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  actionButton: {
    flex: 1,
  },
  cardContent: {
    gap: spacing.md,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  description: {
    fontSize: 15,
    lineHeight: 23,
  },
  factDivider: {
    borderTopWidth: 1,
    marginBottom: -spacing.xs,
  },
  factRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  factLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  factValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13.5,
    lineHeight: 20,
  },
  requirementsContent: {
    gap: spacing.sm + 2,
  },
  requirementRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  requirementTextWrap: {
    flex: 1,
    gap: spacing.xs,
  },
  tagSection: {
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  tagWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  careIconCircle: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  careLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  careValue: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 21,
  },
  notesSection: {
    gap: spacing.sm,
  },
  notesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  addNoteLink: {
    fontSize: 14,
    fontWeight: '700',
  },
  emptyNotesCard: {
    marginTop: spacing.xs,
  },
  mutedText: {
    fontSize: 13.5,
    lineHeight: 20,
  },
});
