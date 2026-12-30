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
  initialValue: T,
  options: { keepPreviousData?: boolean } = {}
): {
  data: T;
  isLoading: boolean;
  error: Error | null;
  refresh: () => Promise<void>;
  reload: () => Promise<void>;
} {
  const keepPreviousData = options.keepPreviousData ?? false;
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
  const seqRef = useRef(0);
  useEffect(() => {
    queryRef.current = queryFn;
  }, [queryFn]);

  const runQuery = useCallback(async () => {
    const seq = ++seqRef.current;
    try {
      const value = await queryRef.current();
      if (seq === seqRef.current) {
        setState({ key, data: value, loaded: true, error: null });
      }
    } catch (err) {
      if (seq === seqRef.current) {
        const error = err instanceof Error ? err : new Error(String(err));
        setState((prev) => ({ key, data: prev.data, loaded: true, error }));
      }
    }
  }, [key]);

  useEffect(() => {
    const seq = ++seqRef.current;
    queryRef.current()
      .then((value) => {
        if (seq === seqRef.current) {
          setState({ key, data: value, loaded: true, error: null });
        }
      })
      .catch((err: unknown) => {
        if (seq === seqRef.current) {
          const error = err instanceof Error ? err : new Error(String(err));
          setState((prev) => ({ key, data: prev.data, loaded: true, error }));
        }
      });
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
  const showStaleData = keepPreviousData && state.loaded;
  return {
    data: isCurrent || showStaleData ? state.data : initialValue,
    isLoading: !(state.loaded && (isCurrent || keepPreviousData)),
    error: isCurrent || showStaleData ? state.error : null,
    refresh: runQuery,
    reload: runQuery,
  };
}
