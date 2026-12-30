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
): { data: T; isLoading: boolean; refresh: () => Promise<void> } {
  const key = JSON.stringify(deps);
  const [state, setState] = useState<{ key: string; data: T; loaded: boolean }>({
    key,
    data: initialValue,
    loaded: false,
  });

  const queryRef = useRef(queryFn);
  useEffect(() => {
    queryRef.current = queryFn;
  }, [queryFn]);

  const runQuery = useCallback(async () => {
    try {
      const value = await queryRef.current();
      setState({ key, data: value, loaded: true });
    } catch {
      setState((prev) => ({ key, data: prev.data, loaded: true }));
    }
  }, [key]);

  useEffect(() => {
    let cancelled = false;
    queryRef.current()
      .then((value) => {
        if (!cancelled) {
          setState({ key, data: value, loaded: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState((prev) => ({ key, data: prev.data, loaded: true }));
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
    refresh: runQuery,
  };
}
