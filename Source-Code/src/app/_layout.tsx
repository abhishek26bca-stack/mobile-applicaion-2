import 'react-native-url-polyfill/auto';

import { Suspense } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';

import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { Button } from '@/components/ui/Button';
import { colors, spacing } from '@/constants/theme';
import { DATABASE_NAME } from '@/db/schema';
import { migrateDbIfNeeded } from '@/db/sqlite';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { SyncProvider } from '@/sync/SyncContext';

async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDbIfNeeded(db);
}

function RootNavigator() {
  const { session, role, isLoading, isConfigured } = useAuth();
  const isAuthenticated = Boolean(session);

  if (isLoading && isConfigured) {
    return <LoadingScreen label="Checking your session…" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerTintColor: colors.primaryDark,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="+not-found" options={{ title: 'Not found' }} />

      <Stack.Protected guard={!isAuthenticated} redirectTo="/(tabs)/plants">
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={isAuthenticated} redirectTo="/(auth)/sign-in">
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="plants/[plantId]" options={{ title: 'Plant details' }} />
        <Stack.Screen name="notes/[noteId]" options={{ title: 'Field note' }} />
      </Stack.Protected>

      <Stack.Protected
        guard={isAuthenticated && role === 'admin'}
        redirectTo="/(tabs)/plants"
      >
        <Stack.Screen name="admin" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Suspense fallback={<LoadingScreen label="Opening offline database…" />}>
        <SQLiteProvider
          databaseName={DATABASE_NAME}
          onInit={initializeDatabase}
          useSuspense
        >
          <AuthProvider>
            <SyncProvider>
              <RootNavigator />
            </SyncProvider>
          </AuthProvider>
        </SQLiteProvider>
      </Suspense>
    </SafeAreaProvider>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <View style={styles.errorContainer}>
      <ScrollView contentContainerStyle={styles.errorContent}>
        <Text style={styles.errorTitle}>Something went wrong</Text>
        <Text style={styles.errorMessage}>{error.message}</Text>
        <View style={styles.errorButton}>
          <Button label="Try again" onPress={retry} />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  errorContent: {
    gap: spacing.lg,
  },
  errorTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  errorMessage: {
    fontSize: 14,
    color: colors.textMuted,
    lineHeight: 20,
  },
  errorButton: {
    marginTop: spacing.md,
  },
});
