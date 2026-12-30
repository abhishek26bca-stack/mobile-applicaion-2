import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'npf.recentlyViewed.v1';
const MAX_RECENT = 10;

type Listener = () => void;
const listeners = new Set<Listener>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeToRecentlyViewed(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function getRecentlyViewedIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string').slice(0, MAX_RECENT);
  } catch {
    return [];
  }
}

export async function recordRecentlyViewed(plantId: string): Promise<void> {
  if (!plantId) return;
  try {
    const current = await getRecentlyViewedIds();
    const next = [plantId, ...current.filter((id) => id !== plantId)].slice(0, MAX_RECENT);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    emitChange();
  } catch {
    // Recently viewed history is best-effort and never blocks plant details.
  }
}

export async function clearRecentlyViewed(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
    emitChange();
  } catch {
    // Ignore storage errors.
  }
}
