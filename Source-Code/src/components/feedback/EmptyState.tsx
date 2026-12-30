import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Button } from '@/components/ui/Button';
import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export function EmptyState({
  title,
  message,
  icon = 'leaf-outline',
  actionLabel,
  onAction,
  children,
}: {
  title: string;
  message: string;
  icon?: IoniconName;
  actionLabel?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      <View style={[styles.iconCircle, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={30} color={colors.primary} />
      </View>
      <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
      <Text style={[styles.message, { color: colors.textMuted }]}>{message}</Text>
      {actionLabel && onAction ? (
        <View style={styles.primaryAction}>
          <Button label={actionLabel} onPress={onAction} variant="secondary" />
        </View>
      ) : null}
      {children ? <View style={styles.action}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.sm,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  message: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  primaryAction: {
    marginTop: spacing.md,
    alignSelf: 'stretch',
  },
  action: {
    marginTop: spacing.md,
    alignSelf: 'stretch',
    gap: spacing.sm,
  },
});
