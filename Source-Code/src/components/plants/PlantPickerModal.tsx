import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { colors, radius, spacing } from '@/constants/theme';
import { listPlantsLocal } from '@/db/repositories/plants-repository';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import type { Plant } from '@/types';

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
          title="No plants found"
          message="Try a different search, or sync the plant catalog while online."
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
              style={[styles.option, isSelected && styles.selectedOption]}
            >
              <Text style={styles.optionTitle}>{item.commonName}</Text>
              <Text style={styles.optionSubtitle}>{item.scientificName}</Text>
            </Pressable>
          );
        }}
      />
    );
  }, [plants, selectedPlantId, onSelect, onClose]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Choose a plant</Text>
          <Button label="Close" variant="ghost" onPress={onClose} />
        </View>
        <View style={styles.searchBox}>
          <TextField
            label=""
            placeholder="Search common or scientific name"
            value={query}
            onChangeText={setQuery}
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
    backgroundColor: colors.background,
    paddingTop: spacing.xxl,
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
    color: colors.text,
  },
  searchBox: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  list: {
    flex: 1,
    paddingHorizontal: spacing.lg,
  },
  option: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  selectedOption: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.text,
  },
  optionSubtitle: {
    fontSize: 13,
    fontStyle: 'italic',
    color: colors.textMuted,
    marginTop: 2,
  },
});
