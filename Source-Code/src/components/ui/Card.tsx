import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

export interface CardProps extends PropsWithChildren {
  variant?: 'elevated' | 'outlined' | 'soft';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Card({
  children,
  variant = 'outlined',
  onPress,
  style,
  contentStyle,
  accessibilityLabel,
}: CardProps) {
  const { colors, isDark } = useTheme();

  const containerStyle = [
    styles.card,
    variant === 'outlined' && {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    variant === 'soft' && {
      backgroundColor: colors.surfaceAlt,
    },
    variant === 'elevated' && {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: isDark ? colors.border : 'transparent',
      shadowColor: colors.shadow,
      shadowOpacity: 1,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      elevation: 2,
    },
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [
          containerStyle,
          style,
          pressed && { backgroundColor: colors.surfaceAlt },
        ]}
      >
        <View style={contentStyle}>{children}</View>
      </Pressable>
    );
  }

  return <View style={[containerStyle, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
});
