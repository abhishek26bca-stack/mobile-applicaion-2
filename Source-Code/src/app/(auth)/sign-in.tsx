import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Link, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { StatusCard } from '@/components/StatusCard';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { radius, spacing } from '@/constants/theme';
import { useAuth } from '@/features/auth/AuthContext';
import { useTheme } from '@/theme/ThemeContext';

export default function SignInScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { signIn, isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignIn = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter both your email address and password.');
      return;
    }
    setIsSubmitting(true);
    try {
      await signIn(email, password);
      router.replace('/(tabs)');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.hero}>
          <View style={[styles.leafBadge, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="leaf" size={28} color={colors.primary} />
          </View>
          <Text style={[styles.brand, { color: colors.primaryDark }]}>
            Native Plant Finder Notes
          </Text>
          <Text style={[styles.tagline, { color: colors.textMuted }]}>
            Sign in to sync private field notes and favourites across your devices.
          </Text>
        </View>

        {!isConfigured ? (
          <StatusCard
            tone="info"
            title="Accounts are optional right now"
            message="Cloud accounts aren’t configured in this build, but you can browse the full plant catalog and keep private notes on this device. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to enable sign-in."
          />
        ) : null}

        {error ? <StatusCard tone="error" title="Sign-in failed" message={error} /> : null}

        <View
          style={[
            styles.formCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <TextField
            label="Email"
            placeholder="you@example.com"
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            value={email}
            onChangeText={setEmail}
            leftIcon="mail-outline"
          />
          <TextField
            label="Password"
            placeholder="Your password"
            secureTextEntry
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
            leftIcon="lock-closed-outline"
            onSubmitEditing={() => {
              void handleSignIn();
            }}
          />
          <Button
            label="Sign in"
            onPress={() => {
              void handleSignIn();
            }}
            loading={isSubmitting}
            disabled={!isConfigured}
          />
        </View>

        <View style={styles.footerRow}>
          <Text style={[styles.footerText, { color: colors.textMuted }]}>New here? </Text>
          <Link href="/(auth)/sign-up" style={[styles.link, { color: colors.primaryDark }]}>
            Create an account
          </Link>
        </View>

        <Button
          label="Continue browsing without an account"
          variant="outline"
          icon="leaf-outline"
          onPress={() => router.replace('/(tabs)')}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    paddingTop: spacing.xxl + spacing.lg,
    gap: spacing.lg,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  leafBadge: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  brand: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  tagline: {
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
  },
  formCard: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 14,
  },
  link: {
    fontSize: 14,
    fontWeight: '700',
  },
});
