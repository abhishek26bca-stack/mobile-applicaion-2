import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';

import { subscribeToDataChanges } from '@/db/sqlite';

/**
 * Re-queries local SQLite whenever:
 *  - component mounts or dependencies change
 *  - screen regains navigation focus
 *  - local repositories or sync signal a data change
 */
export function useLiveQuery<T>(
  queryFn: () => Promise<T>,
  deps: readonly unknown[],
  initialValue: T
): {
  data: T;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  reload: () => Promise<void>;
} {
  const key = JSON.stringify(deps);
  const [state, setState] = useState<{
    key: string;
    data: T;
    loaded: boolean;
    error: Error | null;
  }>({
    key,
    data: initialValue,
    loaded: false,
    error: null,
  });

  const queryRef = useRef(queryFn);
  useEffect(() => {
    queryRef.current = queryFn;
  }, [queryFn]);

  const runQuery = useCallback(async () => {
    try {
      const value = await queryRef.current();
      setState({ key, data: value, loaded: true, error: null });
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      setState((prev) => ({ key, data: prev.data, loaded: true, error }));
    }
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    queryRef.current()
      .then((value) => {
        if (!cancelled) {
          setState({ key, data: value, loaded: true, error: null });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const error = err instanceof Error ? err : new Error(String(err));
          setState((prev) => ({ key, data: prev.data, loaded: true, error }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    return subscribeToDataChanges(() => {
      void runQuery();
    });
  }, [runQuery]);

  useFocusEffect(
    useCallback(() => {
      void runQuery();
    }, [runQuery])
  );

  const isCurrent = state.key === key;
  return {
    data: isCurrent ? state.data : initialValue,
    isLoading: !(isCurrent && state.loaded),
    error: isCurrent ? state.error : null,
    refresh: runQuery,
    reload: runQuery,
  };
}
