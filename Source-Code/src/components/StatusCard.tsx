import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/constants/theme';

type StatusTone = 'info' | 'success' | 'warning' | 'error' | 'neutral';

interface StatusCardProps {
  title: string;
  message: string;
  tone?: StatusTone;
}

const TONE_STYLES: Record<StatusTone, { bg: string; border: string; title: string }> = {
  info: { bg: colors.infoSoft, border: '#C4DCF7', title: colors.info },
  success: { bg: colors.primarySoft, border: '#C4E2CF', title: colors.primaryDark },
  warning: { bg: colors.warningSoft, border: '#F3D79B', title: colors.warning },
  error: { bg: colors.dangerSoft, border: '#F5C6C2', title: colors.danger },
  neutral: { bg: colors.surfaceAlt, border: colors.border, title: colors.text },
};

export function StatusCard({ title, message, tone = 'info' }: StatusCardProps) {
  const palette = TONE_STYLES[tone];
  return (
    <View style={[styles.card, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.title, { color: palette.title }]}>{title}</Text>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.md,
    borderWidth: 1,
    padding: spacing.lg,
    width: '100%',
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
  message: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 20,
  },
});
