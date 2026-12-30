import { useCallback, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { StatusCard } from '@/components/StatusCard';
import { PlantPickerModal } from '@/components/plants/PlantPickerModal';
import { Badge, SyncStateBadge } from '@/components/ui/Badge';
import { AppHeader } from '@/components/ui/AppHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import { getPlantLocal } from '@/db/repositories/plants-repository';
import {
  deleteNoteLocal,
  getNoteConflict,
  getNoteLocal,
  resolveNoteConflict,
  saveNoteLocal,
  type ConflictResolution,
} from '@/db/repositories/notes-repository';
import { useLocalUser } from '@/hooks/useLocalUser';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { parseObservedDate, toDateInputValue } from '@/lib/date';
import { useSync } from '@/sync/SyncContext';
import { useTheme } from '@/theme/ThemeContext';
import type { PlantNote } from '@/types';
import type { NoteDto } from '@/types/api';

interface LocalSnapshot {
  title: string | null;
  body: string;
  location_text: string | null;
  observed_at: string | null;
  plant_id: string;
  deleted_at: string | null;
}

function parseJsonSafe<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

interface NoteFormState {
  key: string;
  plantId: string;
  title: string;
  body: string;
  locationText: string;
  observedDate: string;
}

function buildFormState(
  key: string,
  isNew: boolean,
  initialPlantId: string | undefined,
  note: PlantNote | null
): NoteFormState {
  if (!isNew && note) {
    return {
      key,
      plantId: note.plantId,
      title: note.title ?? '',
      body: note.body,
      locationText: note.locationText ?? '',
      observedDate: toDateInputValue(note.observedAt),
    };
  }
  return {
    key,
    plantId: initialPlantId ?? '',
    title: '',
    body: '',
    locationText: '',
    observedDate: '',
  };
}

export default function NoteEditorScreen() {
  const { noteId, plantId: initialPlantId } = useLocalSearchParams<{
    noteId: string;
    plantId?: string;
  }>();
  const isNew = noteId === 'new';
  const { colors } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { localUserId, isGuest } = useLocalUser();
  const { triggerDebouncedSync, isOnline } = useSync();

  const { data: existingNote, isLoading } = useLiveQuery(
    () => (isNew ? Promise.resolve(null) : getNoteLocal(db, localUserId, noteId)),
    [isNew, localUserId, noteId],
    null
  );

  const { data: conflict } = useLiveQuery(
    () =>
      isNew || isGuest
        ? Promise.resolve(null)
        : getNoteConflict(db, localUserId, noteId),
    [isNew, isGuest, localUserId, noteId, existingNote?.syncState],
    null
  );

  // Form state keyed by note identity so background sync updates never clobber in-progress typing.
  const targetFormKey = isNew
    ? `new:${initialPlantId ?? ''}`
    : existingNote
      ? `loaded:${noteId}`
      : `pending:${noteId}`;
  const [form, setForm] = useState<NoteFormState>(() =>
    buildFormState(targetFormKey, isNew, initialPlantId, null)
  );
  if (form.key !== targetFormKey) {
    setForm(buildFormState(targetFormKey, isNew, initialPlantId, existingNote));
  }

  const { plantId: selectedPlantId, title, body, locationText, observedDate } = form;
  const [pickerVisible, setPickerVisible] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: selectedPlant } = useLiveQuery(
    () => (selectedPlantId ? getPlantLocal(db, selectedPlantId) : Promise.resolve(null)),
    [selectedPlantId],
    null
  );

  const navigateBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/notes');
    }
  }, [router]);

  const handleSave = async () => {
    setError(null);
    if (!selectedPlantId) {
      setError('Choose a plant for this note.');
      return;
    }
    if (!body.trim()) {
      setError('Write some observation details before saving.');
      return;
    }
    let observedAtIso: string | null = null;
    if (observedDate.trim()) {
      observedAtIso = parseObservedDate(observedDate);
      if (!observedAtIso) {
        setError('Observation date must use YYYY-MM-DD format (for example 2026-05-14).');
        return;
      }
    }

    setIsSaving(true);
    try {
      await saveNoteLocal(db, localUserId, {
        id: isNew ? undefined : noteId,
        plantId: selectedPlantId,
        title: title.trim() ? title : null,
        body,
        locationText: locationText.trim() ? locationText : null,
        observedAt: observedAtIso,
      });
      if (!isGuest) triggerDebouncedSync(700);
      navigateBack();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = () => {
    Alert.alert(
      'Delete note?',
      isGuest
        ? 'This permanently removes the note from this device.'
        : 'This removes the note from your devices on the next sync.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteNoteLocal(db, localUserId, noteId)
              .then(() => {
                if (!isGuest) triggerDebouncedSync(700);
                navigateBack();
              })
              .catch((err: unknown) => {
                setError(err instanceof Error ? err.message : 'Could not delete note.');
              });
          },
        },
      ]
    );
  };

  const handleResolveConflict = async (resolution: ConflictResolution) => {
    setError(null);
    setIsSaving(true);
    try {
      const resultingId = await resolveNoteConflict(
        db,
        localUserId,
        noteId,
        resolution
      );
      if (resolution === 'keep-server') {
        const refreshed = await getNoteLocal(db, localUserId, noteId);
        if (refreshed) {
          setForm((prev) => ({
            ...prev,
            plantId: refreshed.plantId,
            title: refreshed.title ?? '',
            body: refreshed.body,
            locationText: refreshed.locationText ?? '',
            observedDate: toDateInputValue(refreshed.observedAt),
          }));
        }
        triggerDebouncedSync(1200);
      } else {
        // keep-mine and keep-both create pending outbox mutations to push.
        triggerDebouncedSync(400);
      }

      if (resolution === 'keep-both' && resultingId !== noteId) {
        router.replace({
          pathname: '/notes/[noteId]',
          params: { noteId: resultingId },
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve conflict.');
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading && !isNew) {
    return <LoadingScreen label="Opening note…" />;
  }

  if (!isNew && !existingNote) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <EmptyState
          title="Note not found"
          message={
            isGuest
              ? 'This note is no longer on this device.'
              : 'This note may have been deleted on another device or belongs to a different account.'
          }
        >
          <Button label="Back to my notes" onPress={() => router.replace('/(tabs)/notes')} />
        </EmptyState>
      </View>
    );
  }

  const serverDto: NoteDto | null = conflict
    ? parseJsonSafe<NoteDto>(conflict.serverJson)
    : null;
  const localSnapshot: LocalSnapshot | null = conflict
    ? parseJsonSafe<LocalSnapshot>(conflict.localJson)
    : null;
  const isDeleteConflict = Boolean(localSnapshot?.deleted_at);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title={isNew ? 'New field note' : 'Edit field note'}
        subtitle={isGuest ? 'Saved privately on this device' : undefined}
        showBack
        onBack={navigateBack}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {!isNew && existingNote ? (
            <View style={styles.statusRow}>
              {isGuest ? (
                <Badge label="On this device" tone="success" />
              ) : (
                <SyncStateBadge state={existingNote.syncState} />
              )}
            </View>
          ) : null}

          {error ? (
            <StatusCard tone="error" title="Check your note" message={error} />
          ) : null}

          {/* Conflict review UI */}
          {conflict ? (
            <View style={styles.conflictBox}>
              <StatusCard
                tone="warning"
                title={isDeleteConflict ? 'Delete conflict' : 'Version conflict'}
                message={
                  isDeleteConflict
                    ? 'You deleted this note on this device, but it was also edited elsewhere. Choose how to resolve it — nothing has been overwritten.'
                    : 'This note was changed elsewhere after your last sync. Compare both versions below and pick what to keep. Your changes are not lost.'
                }
              />

              <Card variant="outlined" contentStyle={styles.compareCard}>
                <Text style={[styles.compareHeading, { color: colors.primaryDark }]}>
                  Your version (on this device)
                </Text>
                {localSnapshot ? (
                  <>
                    {localSnapshot.deleted_at ? (
                      <Text style={[styles.deletedTag, { color: colors.danger }]}>
                        Marked for deletion locally
                      </Text>
                    ) : null}
                    <Text style={[styles.compareTitle, { color: colors.text }]}>
                      {localSnapshot.title || '(No title)'}
                    </Text>
                    <Text style={[styles.compareBody, { color: colors.text }]}>
                      {localSnapshot.body}
                    </Text>
                    {localSnapshot.location_text ? (
                      <Text style={[styles.compareMeta, { color: colors.textMuted }]}>
                        Location: {localSnapshot.location_text}
                      </Text>
                    ) : null}
                    {localSnapshot.observed_at ? (
                      <Text style={[styles.compareMeta, { color: colors.textMuted }]}>
                        Observed: {localSnapshot.observed_at.slice(0, 10)}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </Card>

              <Card variant="outlined" contentStyle={styles.compareCard}>
                <Text style={[styles.compareHeading, { color: colors.primaryDark }]}>
                  Server version (other device / cloud)
                </Text>
                {serverDto ? (
                  serverDto.deleted_at ? (
                    <Text style={[styles.deletedTag, { color: colors.danger }]}>
                      Deleted on the server
                    </Text>
                  ) : (
                    <>
                      <Text style={[styles.compareTitle, { color: colors.text }]}>
                        {serverDto.title || '(No title)'}
                      </Text>
                      <Text style={[styles.compareBody, { color: colors.text }]}>
                        {serverDto.body}
                      </Text>
                      {serverDto.location_text ? (
                        <Text style={[styles.compareMeta, { color: colors.textMuted }]}>
                          Location: {serverDto.location_text}
                        </Text>
                      ) : null}
                      {serverDto.observed_at ? (
                        <Text style={[styles.compareMeta, { color: colors.textMuted }]}>
                          Observed: {serverDto.observed_at.slice(0, 10)}
                        </Text>
                      ) : null}
                    </>
                  )
                ) : null}
              </Card>

              <View style={styles.resolutionButtons}>
                <Button
                  label="Keep mine (use my version)"
                  onPress={() => {
                    void handleResolveConflict('keep-mine');
                  }}
                  loading={isSaving}
                />
                <Button
                  label="Use server version"
                  variant="secondary"
                  onPress={() => {
                    void handleResolveConflict('keep-server');
                  }}
                  disabled={isSaving}
                />
                <Button
                  label="Keep both (save mine as a new note)"
                  variant="secondary"
                  onPress={() => {
                    void handleResolveConflict('keep-both');
                  }}
                  disabled={isSaving}
                />
              </View>
            </View>
          ) : null}

          <Card variant="outlined" contentStyle={styles.formCard}>
            <Text style={[styles.label, { color: colors.text }]}>Plant</Text>
            <Pressable
              onPress={() => setPickerVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Choose a plant for this note"
              style={[
                styles.plantSelector,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              {selectedPlant ? (
                <View>
                  <Text style={[styles.plantCommonName, { color: colors.text }]}>
                    {selectedPlant.commonName}
                  </Text>
                  <Text
                    style={[styles.plantScientificName, { color: colors.textMuted }]}
                  >
                    {selectedPlant.scientificName}
                  </Text>
                </View>
              ) : selectedPlantId ? (
                <Text style={[styles.plantPlaceholder, { color: colors.primaryDark }]}>
                  Plant ID: {selectedPlantId}
                </Text>
              ) : (
                <Text style={[styles.plantPlaceholder, { color: colors.primary }]}>
                  Tap to choose a native plant…
                </Text>
              )}
            </Pressable>

            <TextField
              label="Title (optional)"
              placeholder="e.g. First bloom of the season"
              value={title}
              onChangeText={(value) =>
                setForm((prev) => ({ ...prev, title: value }))
              }
              maxLength={200}
            />
            <TextField
              label="Observation notes"
              placeholder="Describe what you saw, pollinators, growth stage, conditions…"
              value={body}
              onChangeText={(value) =>
                setForm((prev) => ({ ...prev, body: value }))
              }
              multiline
              numberOfLines={6}
            />
            <TextField
              label="Location (optional)"
              placeholder="e.g. Creek trail, north meadow"
              value={locationText}
              onChangeText={(value) =>
                setForm((prev) => ({ ...prev, locationText: value }))
              }
              maxLength={300}
            />
            <TextField
              label="Observation date (optional)"
              placeholder="YYYY-MM-DD"
              hint="Leave blank to omit. Example: 2026-05-14"
              value={observedDate}
              onChangeText={(value) =>
                setForm((prev) => ({ ...prev, observedDate: value }))
              }
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
            />

            <Text style={[styles.hintText, { color: colors.textMuted }]}>
              {isGuest
                ? 'Saved privately on this device — works completely offline. Sign in from Profile to sync notes across devices.'
                : isOnline
                  ? 'Saves offline instantly and syncs to your account automatically.'
                  : 'You are offline — this note saves to your device now and syncs when you reconnect.'}
            </Text>

            {conflict ? (
              <StatusCard
                tone="info"
                title="Resolve conflict first"
                message="Use one of the conflict options above before editing and saving this note."
              />
            ) : (
              <Button
                label={isNew ? 'Save note' : 'Save changes'}
                onPress={() => {
                  void handleSave();
                }}
                loading={isSaving}
              />
            )}

            {!isNew ? (
              <Button
                label="Delete note"
                variant="danger"
                onPress={handleDelete}
                disabled={isSaving}
              />
            ) : null}
          </Card>

          <PlantPickerModal
            visible={pickerVisible}
            userId={localUserId}
            selectedPlantId={selectedPlantId}
            onSelect={(plant) =>
              setForm((prev) => ({ ...prev, plantId: plant.id }))
            }
            onClose={() => setPickerVisible(false)}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  formCard: {
    gap: spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  plantSelector: {
    borderWidth: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  plantCommonName: {
    fontSize: 16,
    fontWeight: '700',
  },
  plantScientificName: {
    fontSize: 13,
    fontStyle: 'italic',
    marginTop: 2,
  },
  plantPlaceholder: {
    fontSize: 15,
    fontWeight: '600',
  },
  hintText: {
    fontSize: 12,
    lineHeight: 18,
  },
  conflictBox: {
    gap: spacing.md,
  },
  compareCard: {
    gap: spacing.xs,
  },
  compareHeading: {
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginBottom: spacing.xs,
  },
  compareTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  compareBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  compareMeta: {
    fontSize: 12,
  },
  deletedTag: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  resolutionButtons: {
    gap: spacing.sm,
  },
});
