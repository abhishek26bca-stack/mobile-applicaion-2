import 'react-native-url-polyfill/auto';

import { Suspense, type PropsWithChildren } from 'react';
import { StyleSheet, View } from 'react-native';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';

import { EmptyState } from '@/components/feedback/EmptyState';
import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { WelcomeScreen } from '@/components/WelcomeScreen';
import { PageTransition } from '@/components/PageTransition';
import { spacing } from '@/constants/theme';
import { DATABASE_NAME } from '@/db/schema';
import { migrateDbIfNeeded } from '@/db/sqlite';
import { ensureLocalCatalogSeeded } from '@/db/repositories/plants-repository';
import { AuthProvider, useAuth } from '@/features/auth/AuthContext';
import { ensureGuestSampleData } from '@/services/guest-seed';
import { SyncProvider } from '@/sync/SyncContext';
import { ThemeProvider, useTheme } from '@/theme/ThemeContext';

async function initializeDatabase(db: SQLiteDatabase): Promise<void> {
  await migrateDbIfNeeded(db);
  await ensureLocalCatalogSeeded(db);
  await ensureGuestSampleData(db);
}

function RootNavigator() {
  const { session, role, isLoading, isConfigured } = useAuth();
  const { colors, isDark } = useTheme();
  const isAuthenticated = Boolean(session);

  if (isLoading && isConfigured) {
    return <LoadingScreen label="Checking your session…" />;
  }

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <PageTransition />
      <Stack
        screenOptions={{
          headerShown: false,
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          headerTintColor: colors.primaryDark,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="+not-found" options={{ headerShown: false }} />

        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="plants/[plantId]" options={{ headerShown: false }} />
        <Stack.Screen name="notes/[noteId]" options={{ headerShown: false }} />

        <Stack.Protected guard={!isAuthenticated} redirectTo="/(tabs)">
          <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected
          guard={isAuthenticated && role === 'admin'}
          redirectTo="/(tabs)"
        >
          <Stack.Screen name="admin" options={{ headerShown: false }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <WelcomeScreen>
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
        </WelcomeScreen>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <ErrorBoundarySurface>
      <ErrorBoundaryBody message={error.message} onRetry={retry} />
    </ErrorBoundarySurface>
  );
}

function ErrorBoundarySurface({ children }: PropsWithChildren) {
  const { colors } = useTheme();
  return (
    <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
      {children}
    </View>
  );
}

function ErrorBoundaryBody({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <EmptyState
      icon="alert-circle-outline"
      title="Something went wrong"
      message={message}
      actionLabel="Try again"
      onAction={onRetry}
    />
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
});
