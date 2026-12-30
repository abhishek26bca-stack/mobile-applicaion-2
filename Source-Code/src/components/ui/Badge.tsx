import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';
import type { SyncState } from '@/types';

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info';
}) {
  const palette = {
    neutral: { bg: colors.surfaceAlt, text: colors.textMuted },
    success: { bg: colors.primarySoft, text: colors.primaryDark },
    warning: { bg: colors.warningSoft, text: colors.warning },
    danger: { bg: colors.dangerSoft, text: colors.danger },
    info: { bg: colors.infoSoft, text: colors.info },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.text }]}>{label}</Text>
    </View>
  );
}

export function SyncStateBadge({ state }: { state: SyncState }) {
  if (state === 'pending') return <Badge label="Pending sync" tone="warning" />;
  if (state === 'conflict') return <Badge label="Needs review" tone="danger" />;
  return <Badge label="Synced" tone="success" />;
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
