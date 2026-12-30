import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PlantImage } from '@/components/plants/PlantImage';
import { sunlightIconName } from '@/components/plants/sunlight';
import { Badge } from '@/components/ui/Badge';
import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';
import type { Plant } from '@/types';

export interface PlantCardProps {
  plant?: Plant;
  commonName?: string;
  scientificName?: string;
  family?: string | null;
  nativeRegion?: string | null;
  bloomSeason?: string | null;
  sunlight?: string | null;
  soil?: string | null;
  imageUrl?: string | null;
  description?: string | null;
  isFavorite?: boolean;
  noteCount?: number;
  isPublished?: boolean;
  layout?: 'horizontal' | 'vertical';
  onPress: () => void;
  onToggleFavorite?: () => void;
  rightActionLabel?: string;
}

export function PlantCard({
  plant,
  commonName,
  scientificName,
  family,
  nativeRegion,
  bloomSeason,
  sunlight,
  imageUrl,
  description,
  isFavorite = false,
  noteCount = 0,
  isPublished = true,
  layout = 'horizontal',
  onPress,
  onToggleFavorite,
  rightActionLabel,
}: PlantCardProps) {
  const { colors, isDark } = useTheme();

  const resolvedCommonName = commonName ?? plant?.commonName ?? '';
  const resolvedScientificName = scientificName ?? plant?.scientificName ?? '';
  const resolvedFamily = family !== undefined ? family : (plant?.family ?? null);
  const resolvedRegion = nativeRegion !== undefined ? nativeRegion : (plant?.nativeRegion ?? null);
  const resolvedBloom = bloomSeason !== undefined ? bloomSeason : (plant?.bloomSeason ?? null);
  const resolvedSunlight = sunlight !== undefined ? sunlight : (plant?.sunlight ?? null);
  const resolvedImageUrl = imageUrl !== undefined ? imageUrl : (plant?.imageUrl ?? null);
  const resolvedDescription = description !== undefined ? description : (plant?.description ?? null);
  const plantId = plant?.id;

  const heartButton = onToggleFavorite ? (
    <Pressable
      onPress={onToggleFavorite}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={isFavorite ? 'Remove from favourites' : 'Add to favourites'}
      accessibilityState={{ checked: isFavorite }}
      style={({ pressed }) => [
        layout === 'vertical' ? styles.favoriteOverlay : styles.favoriteInline,
        layout === 'vertical' && {
          backgroundColor: isDark ? 'rgba(14, 23, 18, 0.78)' : 'rgba(255, 255, 255, 0.92)',
        },
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <Ionicons
        name={isFavorite ? 'heart' : 'heart-outline'}
        size={21}
        color={isFavorite ? '#D6453D' : layout === 'vertical' ? '#2F4A3A' : colors.textMuted}
      />
    </Pressable>
  ) : rightActionLabel ? (
    <Text style={[styles.rightAction, { color: colors.primaryDark }]}>{rightActionLabel}</Text>
  ) : null;

  if (layout === 'vertical') {
    return (
      <View
        style={[
          styles.verticalCard,
          {
            backgroundColor: colors.surface,
            borderColor: isDark ? colors.border : 'transparent',
            shadowColor: colors.shadow,
          },
        ]}
      >
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`View ${resolvedCommonName}`}
          style={({ pressed }) => [pressed && { opacity: 0.92 }]}
        >
          <View style={styles.verticalImageWrap}>
            <PlantImage
              plantId={plantId}
              imageUrl={resolvedImageUrl}
              style={styles.verticalImage}
              borderRadius={0}
              iconSize={40}
            />
            {resolvedSunlight ? (
              <View style={[styles.sunlightPillOverlay, { backgroundColor: isDark ? 'rgba(14, 23, 18, 0.82)' : 'rgba(255, 255, 255, 0.94)' }]}>
                <Ionicons
                  name={sunlightIconName(resolvedSunlight)}
                  size={12}
                  color={isDark ? '#F2C15E' : '#B26A00'}
                />
                <Text style={[styles.sunlightPillText, { color: isDark ? '#F2C15E' : '#6B4300' }]}>
                  {resolvedSunlight}
                </Text>
              </View>
            ) : null}
            {heartButton ? <View style={styles.heartOverlaySlot}>{heartButton}</View> : null}
          </View>

          <View style={styles.verticalBody}>
            <Text style={[styles.commonName, { color: colors.text }]} numberOfLines={1}>
              {resolvedCommonName}
            </Text>
            <Text
              style={[styles.scientificName, { color: colors.primaryDark }]}
              numberOfLines={1}
            >
              {resolvedScientificName}
            </Text>
            <View style={styles.verticalMetaRow}>
              {resolvedBloom ? (
                <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                  {resolvedBloom}
                </Text>
              ) : resolvedRegion ? (
                <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                  {resolvedRegion}
                </Text>
              ) : null}
            </View>
          </View>
        </Pressable>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          shadowColor: colors.shadow,
        },
      ]}
    >
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`View details for ${resolvedCommonName}`}
        style={({ pressed }) => [
          styles.mainPressable,
          pressed && { backgroundColor: colors.surfaceAlt },
        ]}
      >
        <View style={styles.row}>
          <PlantImage
            plantId={plantId}
            imageUrl={resolvedImageUrl}
            style={styles.thumbnail}
            borderRadius={radius.md}
            iconSize={28}
          />

          <View style={styles.contentBlock}>
            <View style={styles.headerRow}>
              <View style={styles.titleBlock}>
                <Text style={[styles.commonName, { color: colors.text }]} numberOfLines={1}>
                  {resolvedCommonName}
                </Text>
                <Text
                  style={[styles.scientificName, { color: colors.primaryDark }]}
                  numberOfLines={1}
                >
                  {resolvedScientificName}
                </Text>
              </View>
            </View>

            {resolvedDescription ? (
              <Text
                style={[styles.description, { color: colors.textMuted }]}
                numberOfLines={2}
              >
                {resolvedDescription}
              </Text>
            ) : null}

            <View style={styles.badgeRow}>
              {resolvedSunlight ? (
                <Badge
                  label={resolvedSunlight}
                  tone="success"
                  icon={sunlightIconName(resolvedSunlight)}
                />
              ) : null}
              {resolvedFamily ? (
                <Text style={[styles.familyText, { color: colors.textMuted }]} numberOfLines={1}>
                  {resolvedFamily}
                </Text>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.bottomRow}>
          <View style={styles.bottomLeft}>
            {resolvedRegion ? (
              <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                Native to {resolvedRegion}
              </Text>
            ) : resolvedBloom ? (
              <Text style={[styles.metaText, { color: colors.textMuted }]} numberOfLines={1}>
                Blooms: {resolvedBloom}
              </Text>
            ) : null}
          </View>

          <View style={styles.footerRow}>
            {noteCount > 0 ? (
              <Badge label={`${noteCount} note${noteCount === 1 ? '' : 's'}`} tone="info" />
            ) : null}
            {!isPublished ? <Badge label="Unpublished" tone="warning" /> : null}
            {onToggleFavorite ? (
              heartButton
            ) : rightActionLabel ? (
              <Text style={[styles.rightAction, { color: colors.primaryDark }]}>
                {rightActionLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  mainPressable: {
    padding: spacing.md,
    gap: spacing.sm + 2,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  thumbnail: {
    width: 84,
    height: 92,
  },
  contentBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  titleBlock: {
    flex: 1,
  },
  commonName: {
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 21,
  },
  scientificName: {
    fontSize: 13,
    fontStyle: 'italic',
    marginTop: 1,
  },
  description: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: 2,
  },
  familyText: {
    fontSize: 11,
    fontWeight: '600',
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  bottomLeft: {
    flex: 1,
  },
  metaBlock: {
    gap: 2,
  },
  metaText: {
    fontSize: 12,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  favoriteInline: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -6,
    marginBottom: -8,
    marginRight: -6,
  },
  rightAction: {
    fontWeight: '700',
    fontSize: 13,
  },
  verticalCard: {
    width: 218,
    borderRadius: radius.lg,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 2,
  },
  verticalImageWrap: {
    width: '100%',
    height: 136,
    position: 'relative',
  },
  verticalImage: {
    width: '100%',
    height: '100%',
  },
  sunlightPillOverlay: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  sunlightPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  heartOverlaySlot: {
    position: 'absolute',
    top: 6,
    right: 6,
  },
  favoriteOverlay: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verticalBody: {
    padding: spacing.md,
    gap: 2,
  },
  verticalMetaRow: {
    marginTop: spacing.xs,
  },
});
