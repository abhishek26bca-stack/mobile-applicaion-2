import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { StatusCard } from '@/components/StatusCard';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { colors, radius, spacing } from '@/constants/theme';
import { upsertPlantsFromServer } from '@/db/repositories/plants-repository';
import {
  adminCreatePlant,
  adminUpdatePlant,
  fetchPlant,
  type PlantWritePayload,
} from '@/services/api-client';
import { useSync } from '@/sync/SyncContext';
import { mapPlantDto } from '@/types/api';

function cleanOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export default function AdminPlantFormScreen() {
  const { plantId } = useLocalSearchParams<{ plantId?: string }>();
  const isEditing = Boolean(plantId);
  const router = useRouter();
  const db = useSQLiteContext();
  const { isOnline } = useSync();

  const [commonName, setCommonName] = useState('');
  const [scientificName, setScientificName] = useState('');
  const [family, setFamily] = useState('');
  const [nativeRegion, setNativeRegion] = useState('');
  const [habitat, setHabitat] = useState('');
  const [bloomSeason, setBloomSeason] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [description, setDescription] = useState('');
  const [isPublished, setIsPublished] = useState(true);

  const [loadingInitial, setLoadingInitial] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!plantId) return;
    let active = true;
    fetchPlant(plantId)
      .then((dto) => {
        if (!active) return;
        setCommonName(dto.common_name);
        setScientificName(dto.scientific_name);
        setFamily(dto.family ?? '');
        setNativeRegion(dto.native_region ?? '');
        setHabitat(dto.habitat ?? '');
        setBloomSeason(dto.bloom_season ?? '');
        setImageUrl(dto.image_url ?? '');
        setDescription(dto.description ?? '');
        setIsPublished(Boolean(dto.is_published));
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load plant details.');
        }
      })
      .finally(() => {
        if (active) setLoadingInitial(false);
      });
    return () => {
      active = false;
    };
  }, [plantId]);

  const handleSave = async () => {
    setError(null);
    if (!isOnline) {
      setError('You are offline. Connect to the internet to save catalog changes.');
      return;
    }
    if (!commonName.trim() || !scientificName.trim()) {
      setError('Common name and scientific name are required.');
      return;
    }

    const payload: PlantWritePayload = {
      common_name: commonName.trim(),
      scientific_name: scientificName.trim(),
      family: cleanOptional(family),
      native_region: cleanOptional(nativeRegion),
      habitat: cleanOptional(habitat),
      bloom_season: cleanOptional(bloomSeason),
      image_url: cleanOptional(imageUrl),
      description: cleanOptional(description),
      is_published: isPublished,
    };

    setSaving(true);
    try {
      const savedDto = isEditing && plantId
        ? await adminUpdatePlant(plantId, payload)
        : await adminCreatePlant(payload);
      await upsertPlantsFromServer(db, [mapPlantDto(savedDto)]);
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/admin/plants');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save plant.');
    } finally {
      setSaving(false);
    }
  };

  if (loadingInitial) {
    return <LoadingScreen label="Loading plant…" />;
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {!isOnline ? (
          <StatusCard
            tone="warning"
            title="Offline"
            message="Reconnect to save changes to the shared plant catalog."
          />
        ) : null}
        {error ? <StatusCard tone="error" title="Could not save" message={error} /> : null}

        <View style={styles.card}>
          <TextField
            label="Common name *"
            placeholder="e.g. Purple Coneflower"
            value={commonName}
            onChangeText={setCommonName}
            maxLength={200}
          />
          <TextField
            label="Scientific name *"
            placeholder="e.g. Echinacea purpurea"
            value={scientificName}
            onChangeText={setScientificName}
            autoCapitalize="words"
            maxLength={200}
          />
          <TextField
            label="Family"
            placeholder="e.g. Asteraceae"
            value={family}
            onChangeText={setFamily}
            maxLength={120}
          />
          <TextField
            label="Native region"
            placeholder="e.g. Eastern North America"
            value={nativeRegion}
            onChangeText={setNativeRegion}
            maxLength={200}
          />
          <TextField
            label="Habitat"
            placeholder="e.g. Prairies, open woodlands, dry slopes"
            value={habitat}
            onChangeText={setHabitat}
            maxLength={300}
          />
          <TextField
            label="Bloom season"
            placeholder="e.g. Summer to early fall"
            value={bloomSeason}
            onChangeText={setBloomSeason}
            maxLength={120}
          />
          <TextField
            label="Image URL (optional)"
            placeholder="https://…"
            value={imageUrl}
            onChangeText={setImageUrl}
            autoCapitalize="none"
            keyboardType="url"
            maxLength={1000}
          />
          <TextField
            label="Description"
            placeholder="Key identifying features, ecological value, and growing notes…"
            value={description}
            onChangeText={setDescription}
            multiline
            numberOfLines={5}
          />

          <View style={styles.switchRow}>
            <View style={styles.switchTextBlock}>
              <Text style={styles.switchLabel}>Published to catalog</Text>
              <Text style={styles.switchHint}>
                Unpublished plants are visible to admins only and hidden from public browsing.
              </Text>
            </View>
            <Switch
              value={isPublished}
              onValueChange={setIsPublished}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.white}
            />
          </View>

          <Button
            label={isEditing ? 'Save changes' : 'Create plant'}
            onPress={() => {
              void handleSave();
            }}
            loading={saving}
            disabled={!isOnline}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.background,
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
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  switchTextBlock: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  switchHint: {
    fontSize: 12,
    color: colors.textMuted,
    lineHeight: 17,
  },
});
