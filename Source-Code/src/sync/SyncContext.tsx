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
import { AppState, type AppStateStatus } from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';
import NetInfo from '@react-native-community/netinfo';

import { useAuth } from '@/features/auth/AuthContext';
import { getOutboxCounts } from '@/db/repositories/outbox-repository';
import { getLastSyncAt } from '@/db/repositories/sync-state-repository';
import { subscribeToDataChanges } from '@/db/sqlite';
import type { SyncStatusSummary } from '@/types';
import { runSyncCycle } from './sync-manager';

interface SyncContextValue extends SyncStatusSummary {
  syncNow: () => Promise<void>;
  triggerDebouncedSync: (delayMs?: number) => void;
  refreshSyncStatus: () => Promise<void>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: PropsWithChildren) {
  const db = useSQLiteContext();
  const { user } = useAuth();
  const userId = user?.id ?? null;

  const [isOnline, setIsOnline] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [conflictCount, setConflictCount] = useState(0);
  const [lastError, setLastError] = useState<string | null>(null);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const previousOnlineRef = useRef<boolean | null>(null);

  const refreshSyncStatus = useCallback(async () => {
    if (!userId) {
      return;
    }
    const counts = await getOutboxCounts(db, userId);
    const conflictsRow = await db.getFirstAsync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM note_conflicts WHERE user_id = ?`,
      userId
    );
    const last = await getLastSyncAt(db, userId);
    setPendingCount(counts.pendingCount);
    setFailedCount(counts.failedCount);
    setConflictCount(Number(conflictsRow?.count ?? 0));
    setLastSyncAt(last);
  }, [db, userId]);

  const syncNow = useCallback(async () => {
    if (!userId || isSyncing) return;
    const net = await NetInfo.fetch();
    const online = net.isConnected !== false && net.isInternetReachable !== false;
    setIsOnline(online);
    if (!online) {
      setLastError('You are offline. Changes will sync when you reconnect.');
      return;
    }

    setIsSyncing(true);
    setLastError(null);
    try {
      await runSyncCycle(db, userId);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Sync failed. Try again later.';
      setLastError(message);
    } finally {
      setIsSyncing(false);
      await refreshSyncStatus().catch(() => undefined);
    }
  }, [db, userId, isSyncing, refreshSyncStatus]);

  const syncNowRef = useRef(syncNow);
  useEffect(() => {
    syncNowRef.current = syncNow;
  }, [syncNow]);

  const triggerDebouncedSync = useCallback((delayMs = 1500) => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      debounceTimer.current = null;
      void syncNowRef.current();
    }, delayMs);
  }, []);

  // Connectivity subscription + auto-sync on reconnect.
  useEffect(() => {
    const unsubscribe = NetInfo.addEventListener((state) => {
      const online = state.isConnected !== false && state.isInternetReachable !== false;
      setIsOnline(online);
      if (online && previousOnlineRef.current === false && userId) {
        triggerDebouncedSync(1500);
      }
      previousOnlineRef.current = online;
    });
    return () => unsubscribe();
  }, [userId, triggerDebouncedSync]);

  // Sync on app foreground.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active' && userId) {
        triggerDebouncedSync(2000);
      }
    });
    return () => subscription.remove();
  }, [userId, triggerDebouncedSync]);

  // Initial sync on sign-in and whenever data changes update summary counts.
  useEffect(() => {
    const initialTimer = setTimeout(() => {
      void refreshSyncStatus().catch(() => undefined);
    }, 0);
    if (userId) {
      triggerDebouncedSync(1200);
    }
    const unsubscribe = subscribeToDataChanges(() => {
      void refreshSyncStatus().catch(() => undefined);
    });
    return () => {
      clearTimeout(initialTimer);
      unsubscribe();
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
        debounceTimer.current = null;
      }
    };
  }, [userId, refreshSyncStatus, triggerDebouncedSync]);

  const value = useMemo<SyncContextValue>(
    () => ({
      isOnline,
      isSyncing,
      lastSyncAt: userId ? lastSyncAt : null,
      pendingCount: userId ? pendingCount : 0,
      conflictCount: userId ? conflictCount : 0,
      failedCount: userId ? failedCount : 0,
      lastError: userId ? lastError : null,
      syncNow,
      triggerDebouncedSync,
      refreshSyncStatus,
    }),
    [
      userId,
      isOnline,
      isSyncing,
      lastSyncAt,
      pendingCount,
      conflictCount,
      failedCount,
      lastError,
      syncNow,
      triggerDebouncedSync,
      refreshSyncStatus,
    ]
  );

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): SyncContextValue {
  const context = useContext(SyncContext);
  if (!context) {
    throw new Error('useSync must be used inside a SyncProvider');
  }
  return context;
}
