import { StyleSheet, Text, View } from 'react-native';
import { Link } from 'expo-router';

import { colors, spacing } from '@/constants/theme';

export default function NotFoundScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Page not found</Text>
      <Text style={styles.message}>This screen does not exist or is no longer available.</Text>
      <Link href="/" style={styles.link}>
        Go back to the app
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  message: {
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  link: {
    marginTop: spacing.md,
    fontSize: 16,
    fontWeight: '700',
    color: colors.primary,
  },
});
