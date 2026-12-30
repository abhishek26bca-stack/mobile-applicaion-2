import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { useTheme } from '@/theme/ThemeContext';
import { useSync } from '@/sync/SyncContext';

export function OfflineBanner() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { isOnline, isSyncing, pendingCount, conflictCount, failedCount, syncNow } = useSync();

  let message: string | null = null;
  let tone: 'offline' | 'info' | 'warn' = 'info';
  let tappable = true;

  if (!isOnline) {
    if (user) {
      message = `Offline mode — using saved data${
        pendingCount > 0
          ? ` (${pendingCount} change${pendingCount === 1 ? '' : 's'} queued)`
          : ''
      }.`;
    } else {
      message = 'Offline mode — browsing plants saved on this device.';
      tappable = false;
    }
    tone = 'offline';
  } else if (!user) {
    // Guests never enqueue sync mutations, so no sync banners while online.
    return null;
  } else if (conflictCount > 0) {
    message = `${conflictCount} note${conflictCount === 1 ? '' : 's'} need conflict review. Tap to sync and review.`;
    tone = 'warn';
  } else if (isSyncing) {
    message = 'Syncing plants, notes, and favorites…';
    tone = 'info';
  } else if (pendingCount > 0 || failedCount > 0) {
    const total = pendingCount + failedCount;
    message = `${total} local change${total === 1 ? '' : 's'} waiting to sync. Tap to sync now.`;
    tone = 'info';
  }

  if (!message) return null;

  const bgColor =
    tone === 'offline'
      ? colors.warningSoft
      : tone === 'warn'
        ? colors.dangerSoft
        : colors.infoSoft;
  const textColor =
    tone === 'offline' ? colors.warning : tone === 'warn' ? colors.danger : colors.info;

  return (
    <Pressable
      disabled={!tappable}
      onPress={() => {
        void syncNow();
      }}
      style={[styles.banner, { backgroundColor: bgColor }]}
    >
      <Ionicons
        name={tone === 'offline' ? 'cloud-offline-outline' : 'sync-outline'}
        size={16}
        color={textColor}
      />
      <Text style={[styles.text, { color: textColor }]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
});
