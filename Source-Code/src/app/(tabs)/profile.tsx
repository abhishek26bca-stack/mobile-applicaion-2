import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { StatusCard } from '@/components/StatusCard';
import { AppHeader } from '@/components/ui/AppHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import {
  discardOutboxItem,
  listProblemOutboxItems,
  requeueOutboxItem,
} from '@/db/repositories/outbox-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { formatDateTime } from '@/lib/date';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';
import { useTheme, type ThemeMode } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export default function ProfileScreen() {
  const { colors, mode, setMode } = useTheme();
  const router = useRouter();
  const db = useSQLiteContext();
  const { user, profile, role, signOut, updateDisplayName, isConfigured } = useAuth();
  const {
    isOnline,
    isSyncing,
    lastSyncAt,
    pendingCount,
    failedCount,
    conflictCount,
    lastError,
    syncNow,
  } = useSync();

  const userId = user?.id ?? '';
  const profileName = profile?.displayName ?? '';
  const [nameState, setNameState] = useState({ source: profileName, value: profileName });
  if (nameState.source !== profileName) {
    setNameState({ source: profileName, value: profileName });
  }
  const displayName = nameState.value;
  const setDisplayName = (value: string) =>
    setNameState({ source: nameState.source, value });

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const { data: problemItems } = useLiveQuery(
    () => (userId ? listProblemOutboxItems(db, userId) : Promise.resolve([])),
    [userId],
    []
  );

  const handleSaveProfile = async () => {
    setProfileMessage(null);
    setProfileError(null);
    setSavingProfile(true);
    try {
      await updateDisplayName(displayName.trim() ? displayName.trim() : null);
      setProfileMessage('Profile updated.');
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : 'Could not update your profile. Updating profile requires a connection.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDiscard = (id: string) => {
    Alert.alert(
      'Discard this queued change?',
      'The unsynced change in this queue item will be removed from the sync queue. Any matching local note text stays on this device until you edit or delete it; discarded favorites and discarded deletes revert to their last synced state.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard change',
          style: 'destructive',
          onPress: () => {
            void discardOutboxItem(db, userId, id);
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    const pendingTotal = pendingCount + failedCount;
    const message =
      pendingTotal > 0
        ? `You have ${pendingTotal} change(s) that have not finished syncing. Your local data stays stored on this device for your account, but won't appear on other devices until it syncs. Sign out anyway?`
        : 'Sign out of your account on this device? Your offline notes and plants stay cached locally for next time.';

    Alert.alert('Sign out', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          void signOut().catch((error: unknown) => {
            Alert.alert(
              'Sign out failed',
              error instanceof Error ? error.message : 'Please try again.'
            );
          });
        },
      },
    ]);
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        title="Profile"
        subtitle={user ? profile?.email || user.email || 'Signed in' : 'Guest mode • Local storage'}
        showBack={false}
      />
      <ScrollView contentContainerStyle={styles.content}>
        {/* Appearance card */}
        <Card variant="outlined" contentStyle={styles.cardContent}>
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
            <Ionicons
              name={mode === 'dark' ? 'moon-outline' : mode === 'light' ? 'sunny-outline' : 'phone-portrait-outline'}
              size={20}
              color={colors.primaryDark}
            />
          </View>
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            Choose a botanical light theme, a night-friendly forest dark theme, or follow your
            device setting.
          </Text>
          <View style={styles.themeRow}>
            {(
              [
                { value: 'light', label: 'Light', icon: 'sunny-outline' },
                { value: 'dark', label: 'Dark', icon: 'moon-outline' },
                { value: 'system', label: 'System', icon: 'phone-portrait-outline' },
              ] as { value: ThemeMode; label: string; icon: IoniconName }[]
            ).map((option) => {
              const selected = mode === option.value;
              return (
                <Pressable
                  key={option.value}
                  onPress={() => setMode(option.value)}
                  accessibilityRole="button"
                  accessibilityLabel={`${option.label} theme`}
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.themeOption,
                    {
                      backgroundColor: selected ? colors.primarySoft : colors.surface,
                      borderColor: selected ? colors.primary : colors.border,
                      opacity: pressed ? 0.85 : 1,
                    },
                  ]}
                >
                  <Ionicons
                    name={option.icon}
                    size={19}
                    color={selected ? colors.primaryDark : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.themeOptionText,
                      { color: selected ? colors.primaryDark : colors.text },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {user ? (
          <>
            {/* Account card */}
            <Card variant="outlined" contentStyle={styles.cardContent}>
              <View style={styles.cardHeaderRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Account</Text>
                <Badge
                  label={role === 'admin' ? 'Admin' : 'Member'}
                  tone={role === 'admin' ? 'info' : 'success'}
                />
              </View>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                {profile?.email || user.email || 'Signed in'}
              </Text>

              <TextField
                label="Display name"
                placeholder="Your name"
                value={displayName}
                onChangeText={setDisplayName}
              />
              {profileMessage ? (
                <Text style={[styles.successText, { color: colors.primaryDark }]}>
                  {profileMessage}
                </Text>
              ) : null}
              {profileError ? (
                <Text style={[styles.errorText, { color: colors.danger }]}>{profileError}</Text>
              ) : null}
              <Button
                label="Save profile"
                variant="secondary"
                onPress={() => {
                  void handleSaveProfile();
                }}
                loading={savingProfile}
              />
            </Card>

            {/* Sync card */}
            <Card variant="outlined" contentStyle={styles.cardContent}>
              <View style={styles.cardHeaderRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Offline & Sync</Text>
                <Badge
                  label={isOnline ? 'Online' : 'Offline'}
                  tone={isOnline ? 'success' : 'warning'}
                />
              </View>

              <View style={styles.statGrid}>
                <Stat label="Queued" value={pendingCount} />
                <Stat label="Failed" value={failedCount} />
                <Stat label="Conflicts" value={conflictCount} />
              </View>

              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                Last synced: {formatDateTime(lastSyncAt)}
              </Text>
              {lastError ? (
                <StatusCard tone="warning" title="Sync notice" message={lastError} />
              ) : null}
              {conflictCount > 0 ? (
                <StatusCard
                  tone="warning"
                  title="Notes need review"
                  message="Some of your notes changed on another device too. Open My Notes → Review to compare and choose which version to keep."
                />
              ) : null}

              <Button
                label="Sync now"
                onPress={() => {
                  void syncNow();
                }}
                loading={isSyncing}
              />

              {problemItems.length > 0 ? (
                <View style={styles.problemList}>
                  <Text style={[styles.subsectionTitle, { color: colors.text }]}>
                    Items needing attention
                  </Text>
                  {problemItems.map((item) => (
                    <View
                      key={item.id}
                      style={[styles.problemItem, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Text style={[styles.problemTitle, { color: colors.text }]}>
                        {item.entityType === 'note' ? 'Note' : 'Favorite'} • {item.operation}
                      </Text>
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>
                        {item.lastError || 'Sync failed'}
                      </Text>
                      <View style={styles.problemActions}>
                        <Button
                          label="Retry"
                          variant="secondary"
                          size="sm"
                          onPress={() => {
                            void requeueOutboxItem(db, userId, item.id).then(() => syncNow());
                          }}
                        />
                        <Button
                          label="Discard"
                          variant="ghost"
                          size="sm"
                          onPress={() => handleDiscard(item.id)}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>

            {role === 'admin' ? (
              <Card variant="outlined" contentStyle={styles.cardContent}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Plant catalog administration
                </Text>
                <Text style={[styles.metaText, { color: colors.textMuted }]}>
                  Add, edit, publish, or archive native plants in the shared catalog. Admin
                  changes are online-only.
                </Text>
                <Button
                  label="Manage plant catalog"
                  onPress={() => router.push('/admin/plants')}
                />
              </Card>
            ) : null}

            <Card variant="outlined" contentStyle={styles.cardContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Session</Text>
              <Button label="Sign out" variant="danger" onPress={handleSignOut} />
            </Card>
          </>
        ) : (
          <>
            <Card variant="outlined" contentStyle={styles.cardContent}>
              <View style={styles.cardHeaderRow}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>
                  Account & Cloud Sync
                </Text>
                <Badge label="Guest" tone="neutral" />
              </View>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                You’re browsing as a guest. Your favourites and field notes are saved privately on
                this device. Sign in or create a free account to sync them securely across devices.
              </Text>
              <Button
                label="Sign in"
                onPress={() => router.push('/(auth)/sign-in')}
                icon="log-in-outline"
              />
              <Button
                label="Create an account"
                variant="secondary"
                onPress={() => router.push('/(auth)/sign-up')}
              />
              {!isConfigured ? (
                <StatusCard
                  tone="info"
                  title="Local-first mode active"
                  message="Cloud authentication is not configured in this build, so everything works offline on this device without an account."
                />
              ) : null}
            </Card>

            <Card variant="outlined" contentStyle={styles.cardContent}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Offline storage
              </Text>
              <Text style={[styles.metaText, { color: colors.textMuted }]}>
                • 56 curated native species with photos and care guides bundled offline{'\n'}
                • Favourites and field notes stored in on-device SQLite{'\n'}
                • Nothing leaves your device unless you sign in and sync
              </Text>
            </Card>
          </>
        )}

        <Card variant="soft" contentStyle={styles.cardContent}>
          <Text style={[styles.subsectionTitle, { color: colors.text }]}>
            Native Plant Finder Notes
          </Text>
          <Text style={[styles.metaText, { color: colors.textMuted }]}>
            Version 1.0.0 • Offline-first native plant field guide with private field notes.
          </Text>
        </Card>
      </ScrollView>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.statBox, { backgroundColor: colors.surfaceAlt }]}>
      <Text style={[styles.statValue, { color: colors.primaryDark }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  cardContent: {
    gap: spacing.md,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  subsectionTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  metaText: {
    fontSize: 13,
    lineHeight: 20,
  },
  successText: {
    fontSize: 13,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
  },
  themeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  themeOption: {
    flex: 1,
    minHeight: 76,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  themeOptionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  statGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statBox: {
    flex: 1,
    borderRadius: radius.sm,
    padding: spacing.md,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 12,
  },
  problemList: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  problemItem: {
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  problemTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  problemActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
