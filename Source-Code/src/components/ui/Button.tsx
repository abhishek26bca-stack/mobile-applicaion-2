import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  icon?: IoniconName;
  disabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  disabled = false,
  loading = false,
  accessibilityLabel,
  style,
}: ButtonProps) {
  const { colors } = useTheme();
  const isDisabled = disabled || loading;

  const isSolid = variant === 'primary' || variant === 'danger';
  const labelColor = isSolid ? colors.onPrimary : colors.primaryDark;

  const backgroundColor =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.dangerSolid
        : variant === 'secondary'
          ? colors.primarySoft
          : 'transparent';

  const borderColor =
    variant === 'secondary'
      ? colors.primaryBorder
      : variant === 'outline'
        ? colors.primary
        : 'transparent';

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        size === 'sm' && styles.sizeSm,
        size === 'lg' && styles.sizeLg,
        { backgroundColor, borderColor, borderWidth: variant === 'secondary' || variant === 'outline' ? 1 : 0 },
        pressed && !isDisabled && styles.pressed,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={labelColor} size="small" />
      ) : (
        <PressableContent
          icon={icon}
          label={label}
          color={labelColor}
          size={size === 'sm' ? 14 : 15}
        />
      )}
    </Pressable>
  );
}

function PressableContent({
  icon,
  label,
  color,
  size,
}: {
  icon?: IoniconName;
  label: string;
  color: string;
  size: number;
}) {
  return (
    <>
      {icon ? <Ionicons name={icon} size={size + 2} color={color} /> : null}
      <Text style={[styles.label, { color, fontSize: size }]}>{label}</Text>
    </>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  sizeSm: {
    minHeight: 40,
    paddingVertical: spacing.xs + 1,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  sizeLg: {
    minHeight: 52,
    paddingHorizontal: spacing.xl,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.5,
  },
  label: {
    fontWeight: '700',
    textAlign: 'center',
  },
});
