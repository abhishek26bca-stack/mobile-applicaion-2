import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Badge } from '@/components/ui/Badge';
import { colors, radius, spacing } from '@/constants/theme';

export interface PlantCardProps {
  commonName: string;
  scientificName: string;
  family?: string | null;
  nativeRegion?: string | null;
  bloomSeason?: string | null;
  isFavorite?: boolean;
  noteCount?: number;
  isPublished?: boolean;
  onPress: () => void;
  onToggleFavorite?: () => void;
  rightActionLabel?: string;
}

export function PlantCard({
  commonName,
  scientificName,
  family,
  nativeRegion,
  bloomSeason,
  isFavorite = false,
  noteCount = 0,
  isPublished = true,
  onPress,
  onToggleFavorite,
  rightActionLabel,
}: PlantCardProps) {
  return (
    <View style={styles.card}>
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [styles.mainPressable, pressed && styles.pressed]}
      >
        <View style={styles.headerRow}>
          <View style={styles.titleBlock}>
            <Text style={styles.commonName}>{commonName}</Text>
            <Text style={styles.scientificName}>{scientificName}</Text>
          </View>
          {onToggleFavorite ? (
            <Pressable
              onPress={onToggleFavorite}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
              style={styles.favoriteButton}
            >
              <Ionicons
                name={isFavorite ? 'heart' : 'heart-outline'}
                size={24}
                color={isFavorite ? '#C0392B' : colors.textMuted}
              />
            </Pressable>
          ) : rightActionLabel ? (
            <Text style={styles.rightAction}>{rightActionLabel}</Text>
          ) : null}
        </View>

        {family || nativeRegion || bloomSeason ? (
          <View style={styles.metaBlock}>
            {family ? <Text style={styles.metaText}>Family: {family}</Text> : null}
            {nativeRegion ? <Text style={styles.metaText}>Native to: {nativeRegion}</Text> : null}
            {bloomSeason ? <Text style={styles.metaText}>Blooms: {bloomSeason}</Text> : null}
          </View>
        ) : null}

        <View style={styles.footerRow}>
          {noteCount > 0 ? <Badge label={`${noteCount} note${noteCount === 1 ? '' : 's'}`} tone="info" /> : null}
          {!isPublished ? <Badge label="Unpublished" tone="warning" /> : null}
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  mainPressable: {
    padding: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.surfaceAlt,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleBlock: {
    flex: 1,
  },
  commonName: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.text,
  },
  scientificName: {
    fontSize: 14,
    fontStyle: 'italic',
    color: colors.primaryDark,
    marginTop: 2,
  },
  favoriteButton: {
    padding: spacing.xs,
  },
  rightAction: {
    color: colors.primary,
    fontWeight: '700',
    fontSize: 13,
  },
  metaBlock: {
    marginTop: spacing.sm,
    gap: 2,
  },
  metaText: {
    fontSize: 13,
    color: colors.textMuted,
  },
  footerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
});
