import { StyleSheet, Text, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

type StatusTone = 'info' | 'success' | 'warning' | 'error' | 'neutral';

export function StatusCard({
  title,
  message,
  tone = 'info',
}: {
  title: string;
  message: string;
  tone?: StatusTone;
}) {
  const { colors, isDark } = useTheme();

  const TONE_STYLES: Record<
    StatusTone,
    { bg: string; border: string; title: string }
  > = {
    info: {
      bg: colors.infoSoft,
      border: isDark ? colors.border : '#C4DCF7',
      title: colors.info,
    },
    success: {
      bg: colors.primarySoft,
      border: colors.primaryBorder,
      title: colors.primaryDark,
    },
    warning: {
      bg: colors.warningSoft,
      border: isDark ? colors.border : '#F3D79B',
      title: colors.warning,
    },
    error: {
      bg: colors.dangerSoft,
      border: isDark ? colors.border : '#F5C6C2',
      title: colors.danger,
    },
    neutral: {
      bg: colors.surfaceAlt,
      border: colors.border,
      title: colors.text,
    },
  };

  const palette = TONE_STYLES[tone];
  return (
    <View style={[styles.card, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.title, { color: palette.title }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.text }]}>{message}</Text>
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
    fontSize: 14,
    lineHeight: 20,
  },
});
