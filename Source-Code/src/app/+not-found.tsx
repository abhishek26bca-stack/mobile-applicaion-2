import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/ui/AppHeader';
import { spacing } from '@/constants/theme';
import { useTheme } from '@/theme/ThemeContext';

export default function NotFoundScreen() {
  const { colors } = useTheme();
  const router = useRouter();

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <AppHeader title="Page not found" showBack />
      <View style={styles.body}>
        <EmptyState
          icon="compass-outline"
          title="We couldn’t find that trail"
          message="This screen does not exist or is no longer available."
          actionLabel="Go to Home"
          onAction={() => router.replace('/(tabs)')}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  body: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
});
