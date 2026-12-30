import { Pressable, StyleSheet, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

export function FilterChip({
  label,
  selected = false,
  onPress,
  icon,
  count,
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IoniconName;
  count?: number;
}) {
  const { colors } = useTheme();
  const foreground = selected ? colors.onPrimary : colors.text;
  const iconColor = selected ? colors.onPrimary : colors.primary;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={count !== undefined ? `${label} (${count})` : label}
      accessibilityState={{ selected }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: selected ? colors.primary : colors.surface,
          borderColor: selected ? colors.primary : colors.border,
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      {icon ? <Ionicons name={icon} size={15} color={iconColor} /> : null}
      <Text style={[styles.text, { color: foreground }]}>{label}</Text>
      {count !== undefined ? (
        <Text
          style={[
            styles.countText,
            { color: selected ? colors.onPrimary : colors.textMuted },
          ]}
        >
          {count}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
