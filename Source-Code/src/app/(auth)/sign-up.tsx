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

export default function SignUpScreen() {
  const { colors } = useTheme();
  const router = useRouter();
  const { signUp, isConfigured } = useAuth();
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignUp = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (password.length < 6) {
      setError('Use a password of at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signUp(email, password, displayName);
      if (result.needsEmailConfirmation) {
        setConfirmationSent(true);
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not create your account. Please try again.'
      );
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
            <Ionicons name="person-add-outline" size={26} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.primaryDark }]}>
            Create your account
          </Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>
            Your field notes and favourites are private to your account and sync across your
            devices.
          </Text>
        </View>

        {!isConfigured ? (
          <StatusCard
            tone="info"
            title="Cloud accounts are not configured"
            message="You can use Native Plant Finder completely offline without an account — notes and favourites stay private on this device."
          />
        ) : null}

        {error ? <StatusCard tone="error" title="Sign-up failed" message={error} /> : null}

        {confirmationSent ? (
          <View
            style={[
              styles.formCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <StatusCard
              tone="success"
              title="Check your email"
              message={`We sent a confirmation link to ${email.trim()}. Confirm your email address, then sign in.`}
            />
            <Link href="/(auth)/sign-in" style={[styles.link, { color: colors.primaryDark }]}>
              Back to sign in
            </Link>
          </View>
        ) : (
          <View
            style={[
              styles.formCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <TextField
              label="Display name (optional)"
              placeholder="e.g. Alex Rivera"
              autoComplete="name"
              value={displayName}
              onChangeText={setDisplayName}
              leftIcon="person-outline"
            />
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
              placeholder="At least 6 characters"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              leftIcon="lock-closed-outline"
            />
            <TextField
              label="Confirm password"
              placeholder="Repeat your password"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              leftIcon="lock-closed-outline"
            />
            <Button
              label="Create account"
              onPress={() => {
                void handleSignUp();
              }}
              loading={isSubmitting}
              disabled={!isConfigured}
            />
          </View>
        )}

        {!confirmationSent ? (
          <View style={styles.footerRow}>
            <Text style={[styles.footerText, { color: colors.textMuted }]}>
              Already have an account?{' '}
            </Text>
            <Link href="/(auth)/sign-in" style={[styles.link, { color: colors.primaryDark }]}>
              Sign in
            </Link>
          </View>
        ) : null}

        <Button
          label="Back to browsing plants"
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
    width: 60,
    height: 60,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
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
    fontSize: 15,
    fontWeight: '700',
  },
});
