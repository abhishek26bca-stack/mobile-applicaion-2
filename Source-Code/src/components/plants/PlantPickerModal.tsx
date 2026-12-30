import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import { listPlantsLocal } from '@/db/repositories/plants-repository';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useTheme } from '@/theme/ThemeContext';
import type { Plant } from '@/types';

import { PlantImage } from './PlantImage';

export function PlantPickerModal({
  visible,
  userId,
  selectedPlantId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  userId: string;
  selectedPlantId?: string;
  onSelect: (plant: Plant) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const db = useSQLiteContext();
  const [query, setQuery] = useState('');

  const { data: plants } = useLiveQuery(
    () => (visible && userId ? listPlantsLocal(db, userId, { query }) : Promise.resolve([])),
    [visible, userId, query],
    []
  );

  const content = useMemo(() => {
    if (plants.length === 0) {
      return (
        <EmptyState
          icon="search-outline"
          title="No plants found"
          message="Try a different common name, scientific name, or family."
        />
      );
    }
    return (
      <FlatList
        data={plants}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const isSelected = item.id === selectedPlantId;
          return (
            <Pressable
              onPress={() => {
                onSelect(item);
                onClose();
              }}
              style={[
                styles.option,
                {
                  backgroundColor: isSelected ? colors.primarySoft : colors.surface,
                  borderColor: isSelected ? colors.primary : colors.border,
                },
              ]}
            >
              <PlantImage
                plantId={item.id}
                imageUrl={item.imageUrl}
                style={styles.thumb}
                borderRadius={radius.sm}
                iconSize={20}
              />
              <View style={styles.optionText}>
                <Text style={[styles.optionTitle, { color: colors.text }]}>
                  {item.commonName}
                </Text>
                <Text style={[styles.optionSubtitle, { color: colors.textMuted }]}>
                  {item.scientificName}
                </Text>
              </View>
            </Pressable>
          );
        }}
      />
    );
  }, [plants, selectedPlantId, onSelect, onClose, colors]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View
        style={[
          styles.container,
          { backgroundColor: colors.background, paddingTop: Math.max(insets.top, spacing.lg) },
        ]}
      >
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Choose a plant</Text>
          <Button label="Close" variant="ghost" size="sm" onPress={onClose} />
        </View>
        <View style={styles.searchBox}>
          <TextField
            label=""
            placeholder="Search common or scientific name"
            value={query}
            onChangeText={setQuery}
            leftIcon="search-outline"
          />
        </View>
        <View style={styles.list}>{content}</View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  searchBox: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  list: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  option: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.md,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  thumb: {
    width: 44,
    height: 44,
  },
  optionText: {
    flex: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  optionSubtitle: {
    fontSize: 13,
    fontStyle: 'italic',
  },
});
