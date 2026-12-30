import { Redirect, Stack } from 'expo-router';

import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { useAuth } from '@/features/auth/AuthContext';
import { useTheme } from '@/theme/ThemeContext';

export default function AdminLayout() {
  const { colors } = useTheme();
  const { role, isLoading, session } = useAuth();

  if (isLoading) {
    return <LoadingScreen label="Checking permissions…" />;
  }

  if (!session || role !== 'admin') {
    return <Redirect href="/(tabs)/explore" />;
  }

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: colors.text, fontWeight: '700' },
        headerTintColor: colors.primaryDark,
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="plants" options={{ title: 'Admin: Plant catalog' }} />
      <Stack.Screen
        name="plant-form"
        options={({ route }) => ({
          title: (route.params as { plantId?: string } | undefined)?.plantId
            ? 'Edit plant'
            : 'New plant',
        })}
      />
    </Stack>
  );
}
