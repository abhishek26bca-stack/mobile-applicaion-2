import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { FilterChip } from '@/components/ui/FilterChip';
import { spacing, radius } from '@/constants/theme';
import {
  ENVIRONMENT_FILTER_OPTIONS,
  SOIL_FILTER_OPTIONS,
  SUNLIGHT_FILTER_OPTIONS,
  WATER_FILTER_OPTIONS,
  countActiveFilterSelections,
  createEmptyFilterSelection,
  matchesPlantFilterSelection,
  matchesPlantSearch,
  toggleInList,
  type EnvironmentFilter,
  type PlantFilterSelection,
  type SoilFilter,
  type SunlightFilter,
  type WaterFilter,
} from '@/data/plant-filters';
import { useTheme } from '@/theme/ThemeContext';
import type { PlantListItem } from '@/types';

export interface PlantFilterModalProps {
  visible: boolean;
  initialSelection: PlantFilterSelection;
  basePlants: readonly PlantListItem[];
  searchQuery: string;
  onClose: () => void;
  onApply: (selection: PlantFilterSelection) => void;
}

export function countModalPreviewMatches(
  basePlants: readonly PlantListItem[],
  searchQuery: string,
  selection: PlantFilterSelection
): number {
  let count = 0;
  for (const plant of basePlants) {
    if (
      matchesPlantSearch(plant, searchQuery) &&
      matchesPlantFilterSelection(plant, selection)
    ) {
      count += 1;
    }
  }
  return count;
}

export function PlantFilterModal({
  visible,
  initialSelection,
  basePlants,
  searchQuery,
  onClose,
  onApply,
}: PlantFilterModalProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<PlantFilterSelection>(() => ({
    sunlights: [...initialSelection.sunlights],
    soilTypes: [...initialSelection.soilTypes],
    waterNeeds: [...initialSelection.waterNeeds],
    environments: [...initialSelection.environments],
    favoritesOnly: initialSelection.favoritesOnly,
  }));

  const draftCount = countActiveFilterSelections(draft);
  const previewCount = countModalPreviewMatches(basePlants, searchQuery, draft);

  const toggleSunlight = (value: SunlightFilter) => {
    setDraft((prev) => ({ ...prev, sunlights: toggleInList(prev.sunlights, value) }));
  };
  const toggleSoil = (value: SoilFilter) => {
    setDraft((prev) => ({ ...prev, soilTypes: toggleInList(prev.soilTypes, value) }));
  };
  const toggleWater = (value: WaterFilter) => {
    setDraft((prev) => ({ ...prev, waterNeeds: toggleInList(prev.waterNeeds, value) }));
  };
  const toggleEnvironment = (value: EnvironmentFilter) => {
    setDraft((prev) => ({
      ...prev,
      environments: toggleInList(prev.environments, value),
    }));
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(10, 20, 14, 0.48)' }]}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss filter dialog"
        />

        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              paddingBottom: Math.max(insets.bottom, spacing.sm),
            },
          ]}
          accessibilityViewIsModal
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerTextWrap}>
              <Text style={[styles.title, { color: colors.text }]}>Advanced filters</Text>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                Combine filters · matches all selected groups
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              hitSlop={8}
              style={[styles.closeButton, { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name="close" size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <FilterSection title="Sunlight" selectedCount={draft.sunlights.length}>
              {SUNLIGHT_FILTER_OPTIONS.map((option) => (
                <FilterChip
                  key={option.value}
                  label={option.label}
                  selected={draft.sunlights.includes(option.value)}
                  onPress={() => toggleSunlight(option.value)}
                />
              ))}
            </FilterSection>

            <FilterSection title="Soil type" selectedCount={draft.soilTypes.length}>
              {SOIL_FILTER_OPTIONS.map((option) => (
                <FilterChip
                  key={option}
                  label={option}
                  selected={draft.soilTypes.includes(option)}
                  onPress={() => toggleSoil(option)}
                />
              ))}
            </FilterSection>

            <FilterSection title="Water requirements" selectedCount={draft.waterNeeds.length}>
              {WATER_FILTER_OPTIONS.map((option) => (
                <FilterChip
                  key={option}
                  label={option}
                  selected={draft.waterNeeds.includes(option)}
                  onPress={() => toggleWater(option)}
                />
              ))}
            </FilterSection>

            <FilterSection
              title="Growing environment"
              selectedCount={draft.environments.length}
            >
              {ENVIRONMENT_FILTER_OPTIONS.map((option) => (
                <FilterChip
                  key={option}
                  label={option}
                  selected={draft.environments.includes(option)}
                  onPress={() => toggleEnvironment(option)}
                />
              ))}
            </FilterSection>

            <FilterSection title="Saved plants" selectedCount={draft.favoritesOnly ? 1 : 0}>
              <FilterChip
                label="Favourites only"
                icon={draft.favoritesOnly ? 'heart' : 'heart-outline'}
                selected={draft.favoritesOnly}
                onPress={() => setDraft((prev) => ({ ...prev, favoritesOnly: !prev.favoritesOnly }))}
              />
            </FilterSection>

            {searchQuery.trim() ? (
              <View style={[styles.searchNotice, { backgroundColor: colors.primarySoft }]}>
                <Ionicons name="search-outline" size={16} color={colors.primaryDark} />
                <Text style={[styles.searchNoticeText, { color: colors.primaryDark }]}>
                  {`Filters also apply to search “${searchQuery.trim()}”`}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.footer,
              { borderTopColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            <View style={styles.footerStatusRow}>
              <Text style={[styles.footerStatusText, { color: colors.textMuted }]}>
                {draftCount === 0
                  ? 'No filter chips selected'
                  : `${draftCount} filter ${draftCount === 1 ? 'option' : 'options'} selected`}
              </Text>
            </View>
            <View style={styles.footerActions}>
              <Button
                label="Clear all"
                variant="outline"
                size="md"
                icon="refresh-outline"
                onPress={() => setDraft(createEmptyFilterSelection())}
                accessibilityLabel="Clear all filter selections"
              />
              <View style={styles.applyButtonWrap}>
                <Button
                  label={`Apply filters (${previewCount})`}
                  accessibilityLabel="Apply filters"
                  icon="checkmark-circle-outline"
                  onPress={() => onApply(draft)}
                />
              </View>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function FilterSection({
  title,
  selectedCount,
  children,
}: {
  title: string;
  selectedCount: number;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
        {selectedCount > 0 ? (
          <Text style={[styles.selectedBadgeText, { color: colors.primaryDark }]}>
            {selectedCount} selected
          </Text>
        ) : null}
      </View>
      <View style={styles.chipsWrap}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    gap: spacing.md,
  },
  headerTextWrap: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12.5,
  },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexShrink: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm + 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  selectedBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  searchNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  searchNoticeText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    borderTopWidth: 1,
    gap: spacing.xs + 2,
  },
  footerStatusRow: {
    alignItems: 'center',
  },
  footerStatusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  applyButtonWrap: {
    flex: 1,
  },
});
