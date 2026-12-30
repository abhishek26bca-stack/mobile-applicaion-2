import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { StatusCard } from '@/components/StatusCard';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function IndexScreen() {
  const router = useRouter();
  const { session, isLoading, isConfigured } = useAuth();

  if (isLoading) {
    return <LoadingScreen label="Loading…" />;
  }

  if (!isConfigured) {
    return (
      <View style={styles.container}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={styles.title}>Native Plant Finder Notes</Text>
          <StatusCard
            tone="warning"
            title="Supabase authentication is not configured yet"
            message={
              'This app uses Supabase Auth for accounts and private notes. Create a .env.local file in the Source-Code folder with:\n\n' +
              'EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co\n' +
              'EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key\n' +
              'EXPO_PUBLIC_API_URL=http://localhost:8000/api/v1\n\n' +
              'Then restart the Expo dev server.'
            }
          />
          <Button
            label="Check configuration again"
            variant="secondary"
            onPress={() => router.replace('/')}
          />
        </ScrollView>
      </View>
    );
  }

  return <Redirect href={session ? '/(tabs)/plants' : '/(auth)/sign-in'} />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.primaryDark,
    textAlign: 'center',
  },
});
