import { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';

import { StatusCard } from '@/components/StatusCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { colors, radius, spacing } from '@/constants/theme';
import {
  discardOutboxItem,
  listProblemOutboxItems,
  requeueOutboxItem,
} from '@/db/repositories/outbox-repository';
import { useAuth } from '@/features/auth/AuthContext';
import { formatDateTime } from '@/lib/date';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSync } from '@/sync/SyncContext';

export default function SettingsScreen() {
  const router = useRouter();
  const db = useSQLiteContext();
  const { user, profile, role, signOut, updateDisplayName } = useAuth();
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
    <ScrollView contentContainerStyle={styles.content}>
      {/* Account card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Account</Text>
          <Badge
            label={role === 'admin' ? 'Admin' : 'Member'}
            tone={role === 'admin' ? 'info' : 'success'}
          />
        </View>
        <Text style={styles.emailText}>{profile?.email || user?.email || 'Signed in'}</Text>

        <TextField
          label="Display name"
          placeholder="Your name"
          value={displayName}
          onChangeText={setDisplayName}
        />
        {profileMessage ? <Text style={styles.successText}>{profileMessage}</Text> : null}
        {profileError ? <Text style={styles.errorText}>{profileError}</Text> : null}
        <Button
          label="Save profile"
          variant="secondary"
          onPress={() => {
            void handleSaveProfile();
          }}
          loading={savingProfile}
        />
      </View>

      {/* Sync card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.sectionTitle}>Offline & Sync</Text>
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

        <Text style={styles.metaText}>Last synced: {formatDateTime(lastSyncAt)}</Text>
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
            <Text style={styles.subsectionTitle}>Items needing attention</Text>
            {problemItems.map((item) => (
              <View key={item.id} style={styles.problemItem}>
                <Text style={styles.problemTitle}>
                  {item.entityType === 'note' ? 'Note' : 'Favorite'} • {item.operation}
                </Text>
                <Text style={styles.metaText}>{item.lastError || 'Sync failed'}</Text>
                <View style={styles.problemActions}>
                  <Button
                    label="Retry"
                    variant="secondary"
                    onPress={() => {
                      void requeueOutboxItem(db, userId, item.id).then(() => syncNow());
                    }}
                  />
                  <Button
                    label="Discard"
                    variant="ghost"
                    onPress={() => handleDiscard(item.id)}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      {/* Admin tools */}
      {role === 'admin' ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Plant catalog administration</Text>
          <Text style={styles.metaText}>
            Add, edit, publish, or archive native plants in the shared catalog. Admin changes are
            online-only.
          </Text>
          <Button
            label="Manage plant catalog"
            onPress={() => router.push('/admin/plants')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Session</Text>
        <Button label="Sign out" variant="danger" onPress={handleSignOut} />
      </View>
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statBox}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },
  subsectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  emailText: {
    fontSize: 14,
    color: colors.textMuted,
  },
  metaText: {
    fontSize: 13,
    color: colors.textMuted,
    lineHeight: 19,
  },
  successText: {
    fontSize: 13,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 13,
    color: colors.danger,
  },
  statGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statBox: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing.md,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.primaryDark,
  },
  statLabel: {
    fontSize: 12,
    color: colors.textMuted,
  },
  problemList: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  problemItem: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  problemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  problemActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
