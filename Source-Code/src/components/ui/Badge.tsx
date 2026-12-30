import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';
import type { SyncState } from '@/types';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];
export type BadgeTone = 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export function Badge({
  label,
  tone = 'neutral',
  icon,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: IoniconName;
}) {
  const { colors } = useTheme();

  const palette = {
    neutral: { bg: colors.surfaceAlt, text: colors.textMuted },
    success: { bg: colors.primarySoft, text: colors.primaryDark },
    warning: { bg: colors.warningSoft, text: colors.warning },
    danger: { bg: colors.dangerSoft, text: colors.danger },
    info: { bg: colors.infoSoft, text: colors.info },
  }[tone];

  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      {icon ? <Ionicons name={icon} size={11} color={palette.text} /> : null}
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
    paddingVertical: 3,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  text: {
    fontSize: 11,
    fontWeight: '700',
  },
});
