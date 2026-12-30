import { Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';
import { useSync } from '@/sync/SyncContext';

export function OfflineBanner() {
  const { isOnline, isSyncing, pendingCount, conflictCount, failedCount, syncNow } = useSync();

  let message: string | null = null;
  let tone: 'offline' | 'info' | 'warn' = 'info';

  if (!isOnline) {
    message = `Offline mode — using saved data${
      pendingCount > 0 ? ` (${pendingCount} change${pendingCount === 1 ? '' : 's'} queued)` : ''
    }.`;
    tone = 'offline';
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

  return (
    <Pressable
      onPress={() => {
        void syncNow();
      }}
      style={[
        styles.banner,
        tone === 'offline' && styles.offline,
        tone === 'warn' && styles.warn,
      ]}
    >
      <Text style={[styles.text, tone !== 'info' && styles.darkText]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.infoSoft,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.sm,
  },
  offline: {
    backgroundColor: colors.warningSoft,
  },
  warn: {
    backgroundColor: colors.dangerSoft,
  },
  text: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.info,
  },
  darkText: {
    color: colors.text,
  },
});
