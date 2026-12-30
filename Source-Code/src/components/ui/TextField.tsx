import { Pressable, StyleSheet, Text, TextInput, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { radius, spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

type IoniconName = React.ComponentProps<typeof Ionicons>['name'];

interface TextFieldProps extends TextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: IoniconName;
  rightIcon?: IoniconName;
  onRightIconPress?: () => void;
  rightAccessibilityLabel?: string;
  containerStyle?: StyleProp<ViewStyle>;
}

export function TextField({
  label,
  error,
  hint,
  leftIcon,
  rightIcon,
  onRightIconPress,
  rightAccessibilityLabel,
  containerStyle,
  style,
  ...rest
}: TextFieldProps) {
  const { colors } = useTheme();
  const hasIcons = Boolean(leftIcon || rightIcon);

  const input = (
    <TextInput
      placeholderTextColor={colors.textMuted}
      style={[
        styles.input,
        { color: colors.text },
        !hasIcons && {
          backgroundColor: colors.surface,
          borderWidth: 1,
          borderColor: error ? colors.danger : colors.border,
          borderRadius: radius.md,
          minHeight: 48,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.md,
        },
        hasIcons && { flex: 1, backgroundColor: 'transparent', paddingHorizontal: spacing.sm },
        rest.multiline && styles.multiline,
        style,
      ]}
      accessibilityLabel={rest.accessibilityLabel ?? (label || rest.placeholder)}
      {...rest}
    />
  );

  return (
    <View style={[styles.wrapper, containerStyle]}>
      {label ? <Text style={[styles.label, { color: colors.text }]}>{label}</Text> : null}
      {hasIcons ? (
        <View
          style={[
            styles.iconInputWrapper,
            {
              backgroundColor: colors.surface,
              borderColor: error ? colors.danger : colors.border,
            },
            rest.multiline && styles.multilineRow,
          ]}
        >
          {leftIcon ? (
            <Ionicons name={leftIcon} size={19} color={colors.textMuted} style={styles.leftIcon} />
          ) : null}
          {input}
          {rightIcon ? (
            <Pressable
              onPress={onRightIconPress}
              disabled={!onRightIconPress}
              accessibilityRole={onRightIconPress ? 'button' : undefined}
              accessibilityLabel={rightAccessibilityLabel}
              hitSlop={8}
              style={styles.rightIcon}
            >
              <Ionicons name={rightIcon} size={19} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      ) : (
        input
      )}
      {error ? <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text> : null}
      {!error && hint ? <Text style={[styles.hintText, { color: colors.textMuted }]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.xs + 2,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  input: {
    fontSize: 16,
    minHeight: 44,
  },
  iconInputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    minHeight: 48,
    paddingLeft: spacing.md,
  },
  multilineRow: {
    alignItems: 'flex-start',
  },
  leftIcon: {
    marginRight: spacing.xs,
  },
  rightIcon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  multiline: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  errorText: {
    fontSize: 12,
  },
  hintText: {
    fontSize: 12,
  },
});
