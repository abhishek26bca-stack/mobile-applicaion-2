import { Redirect, Stack } from 'expo-router';

import { LoadingScreen } from '@/components/feedback/LoadingScreen';
import { colors } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';

export default function AdminLayout() {
  const { role, isLoading, session } = useAuth();

  if (isLoading) {
    return <LoadingScreen label="Checking permissions…" />;
  }

  if (!session || role !== 'admin') {
    return <Redirect href="/(tabs)/plants" />;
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
