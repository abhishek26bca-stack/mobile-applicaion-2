import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { useSQLiteContext } from 'expo-sqlite';
import type { Session, User } from '@supabase/supabase-js';

import { getProfileLocal, upsertProfileLocal } from '@/db/repositories/profile-repository';
import { nowIso } from '@/lib/date';
import { ApiError, fetchMe, updateMe } from '@/services/api-client';
import { requireSupabase, supabase } from '@/services/supabase';
import { mapProfileDto } from '@/types/api';
import type { Profile, UserRole } from '@/types';

interface AuthContextValue {
  isConfigured: boolean;
  isLoading: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  role: UserRole;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (
    email: string,
    password: string,
    displayName?: string
  ) => Promise<{ needsEmailConfirmation: boolean }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateDisplayName: (displayName: string | null) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(() => Boolean(supabase));
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadProfileForUser = useCallback(
    async (userId: string, emailFallback: string) => {
      try {
        const dto = await fetchMe();
        const mapped = mapProfileDto(dto);
        await upsertProfileLocal(db, mapped);
        if (mountedRef.current) setProfile(mapped);
      } catch (error) {
        // Offline or server unreachable: fall back to cached profile so offline data stays usable.
        const cached = await getProfileLocal(db, userId);
        if (mountedRef.current) {
          if (cached) {
            setProfile(cached);
          } else {
            const now = nowIso();
            setProfile({
              id: userId,
              email: emailFallback,
              displayName: null,
              role: 'user',
              createdAt: now,
              updatedAt: now,
            });
          }
        }
        if (error instanceof ApiError && error.status === 401) {
          throw error;
        }
      }
    },
    [db]
  );

  useEffect(() => {
    let active = true;
    let lastLoadedUserId: string | null = null;

    if (!supabase) {
      return;
    }

    const { data: subscription } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);

      if (!nextSession) {
        lastLoadedUserId = null;
        setProfile(null);
        setIsLoading(false);
        return;
      }

      const nextUserId = nextSession.user.id;
      if (event === 'TOKEN_REFRESHED' && lastLoadedUserId === nextUserId) {
        // Token refresh only: session updated above, profile already loaded for this user.
        return;
      }

      lastLoadedUserId = nextUserId;
      setIsLoading(true);
      // Defer to avoid Supabase client lock contention inside onAuthStateChange.
      setTimeout(() => {
        if (!active) return;
        loadProfileForUser(nextSession.user.id, nextSession.user.email ?? '')
          .catch(() => undefined)
          .finally(() => {
            if (active) setIsLoading(false);
          });
      }, 0);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfileForUser]);

  const signIn = useCallback(async (email: string, password: string) => {
    const client = requireSupabase();
    const { error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw new Error(error.message);
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName?: string) => {
      const client = requireSupabase();
      const { data, error } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: displayName?.trim() || undefined,
          },
        },
      });
      if (error) throw new Error(error.message);
      return { needsEmailConfirmation: !data.session };
    },
    []
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setProfile(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session) return;
    await loadProfileForUser(session.user.id, session.user.email ?? '');
  }, [session, loadProfileForUser]);

  const updateDisplayName = useCallback(
    async (displayName: string | null) => {
      const dto = await updateMe(displayName);
      const mapped = mapProfileDto(dto);
      await upsertProfileLocal(db, mapped);
      setProfile(mapped);
    },
    [db]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured: Boolean(supabase),
      isLoading,
      session,
      user: session?.user ?? null,
      profile,
      role: profile?.role ?? 'user',
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateDisplayName,
    }),
    [
      isLoading,
      session,
      profile,
      signIn,
      signUp,
      signOut,
      refreshProfile,
      updateDisplayName,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return context;
}
