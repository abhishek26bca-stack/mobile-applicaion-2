import { env } from '@/config/env';
import type {
  FavoriteDto,
  PlantDto,
  ProfileDto,
  SyncPullRequestBody,
  SyncPullResponseBody,
  SyncPushRequestBody,
  SyncPushResponseBody,
} from '@/types/api';
import { supabase } from './supabase';

export class ApiError extends Error {
  status: number;
  code: string;
  details: unknown;

  constructor(message: string, status: number, code = 'api_error', details: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  timeoutMs?: number;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = await getAccessToken();
  if (!token) {
    throw new ApiError('You must be signed in to perform this action.', 401, 'unauthenticated');
  }

  let url = `${env.apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`;
  if (options.query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.append(key, String(value));
      }
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Check your connection.', 0, 'timeout');
    }
    throw new ApiError(
      'Could not reach the server. Check your internet connection and API URL.',
      0,
      'network_error',
      error instanceof Error ? error.message : undefined
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await response.text();
  let parsed: unknown = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = null;
    }
  }

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    let code = `http_${response.status}`;
    let details: unknown = null;

    if (parsed && typeof parsed === 'object') {
      const obj = parsed as Record<string, unknown>;
      const err = obj.error as Record<string, unknown> | undefined;
      if (err && typeof err === 'object') {
        if (typeof err.message === 'string') message = err.message;
        if (typeof err.code === 'string') code = err.code;
        details = err.details ?? null;
      } else if (typeof obj.detail === 'string') {
        message = obj.detail;
      } else if (obj.detail !== undefined) {
        details = obj.detail;
      }
    }

    if (response.status === 401) {
      message = 'Your session has expired. Please sign in again.';
    } else if (response.status === 403 && message === `Request failed (${response.status})`) {
      message = 'You do not have permission to perform this action.';
    }

    throw new ApiError(message, response.status, code, details);
  }

  return parsed as T;
}

// Profile
export function fetchMe(): Promise<ProfileDto> {
  return request<ProfileDto>('/me');
}

export function updateMe(displayName: string | null): Promise<ProfileDto> {
  return request<ProfileDto>('/me', { method: 'PATCH', body: { display_name: displayName } });
}

// Catalog (reads)
export function fetchPlants(params?: {
  q?: string;
  region?: string;
  updated_since?: string;
  limit?: number;
  offset?: number;
}): Promise<PlantDto[]> {
  return request<PlantDto[]>('/plants', { query: params });
}

export function fetchPlant(plantId: string): Promise<PlantDto> {
  return request<PlantDto>(`/plants/${encodeURIComponent(plantId)}`);
}

// Admin catalog (online-only writes)
export interface PlantWritePayload {
  common_name: string;
  scientific_name: string;
  family?: string | null;
  description?: string | null;
  native_region?: string | null;
  habitat?: string | null;
  bloom_season?: string | null;
  image_url?: string | null;
  sunlight?: string | null;
  soil?: string | null;
  water?: string | null;
  growing_conditions?: string | null;
  is_published?: boolean;
}

export function adminCreatePlant(payload: PlantWritePayload): Promise<PlantDto> {
  return request<PlantDto>('/admin/plants', { method: 'POST', body: payload });
}

export function adminUpdatePlant(
  plantId: string,
  payload: Partial<PlantWritePayload>
): Promise<PlantDto> {
  return request<PlantDto>(`/admin/plants/${encodeURIComponent(plantId)}`, {
    method: 'PUT',
    body: payload,
  });
}

export function adminDeletePlant(plantId: string): Promise<PlantDto> {
  return request<PlantDto>(`/admin/plants/${encodeURIComponent(plantId)}`, {
    method: 'DELETE',
  });
}

// Favorites (online helpers; normal app flow uses local + sync outbox)
export function fetchFavorites(): Promise<FavoriteDto[]> {
  return request<FavoriteDto[]>('/favorites');
}

// Sync
export function syncPull(body: SyncPullRequestBody): Promise<SyncPullResponseBody> {
  return request<SyncPullResponseBody>('/sync/pull', { method: 'POST', body, timeoutMs: 30_000 });
}

export function syncPush(body: SyncPushRequestBody): Promise<SyncPushResponseBody> {
  return request<SyncPushResponseBody>('/sync/push', { method: 'POST', body, timeoutMs: 30_000 });
}
