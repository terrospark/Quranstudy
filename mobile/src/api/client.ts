import { config } from '../config';
import { supabase } from './supabase';

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, code?: string, message?: string) {
    super(message ?? GENERIC_MESSAGE);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

const GENERIC_MESSAGE = 'Something went wrong. Please try again.';
const OFFLINE_MESSAGE = "Can't reach Jariya. Check your Wi-Fi and try again.";

export interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

async function send(path: string, init: ApiInit, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    return await fetch(`${config.apiBaseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: init.signal,
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new ApiError(0, 'offline', OFFLINE_MESSAGE);
  }
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

async function failure(res: Response): Promise<ApiError> {
  const body = await readJson(res);
  const j = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  // Server shape is { error: { code, message } }; flat { error, message } is a fallback.
  const nested = typeof j.error === 'object' && j.error !== null ? (j.error as Record<string, unknown>) : null;
  const code =
    typeof nested?.code === 'string' ? nested.code : typeof j.error === 'string' ? j.error : undefined;
  const serverMessage = typeof nested?.message === 'string' ? nested.message : j.message;
  const message =
    res.status < 500 && typeof serverMessage === 'string' && serverMessage
      ? serverMessage
      : GENERIC_MESSAGE;
  return new ApiError(res.status, code, message);
}

/**
 * True only when the auth server definitively rejected the refresh token.
 * Network drops, timeouts and 5xx are retryable and must not end the session.
 */
function refreshRejected(error: { status?: number; name?: string; message?: string }): boolean {
  if (error.name === 'AuthRetryableFetchError') return false;
  if (error.status === 400 || error.status === 401) return true;
  return error.name === 'AuthApiError' && /refresh token|not found/i.test(error.message ?? '');
}

async function signOutAndThrow(): Promise<never> {
  await supabase.auth.signOut();
  throw new ApiError(401, 'unauthorized', 'Please sign in again.');
}

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const sentToken = data.session?.access_token ?? null;
  let res = await send(path, init, sentToken);

  if (res.status === 401) {
    let token: string | null = null;
    // Another request may already have refreshed while this one was in flight.
    const current = (await supabase.auth.getSession()).data.session?.access_token ?? null;
    if (current && current !== sentToken) {
      token = current;
    } else {
      const refreshed = await supabase.auth.refreshSession();
      if (refreshed.error) {
        if (refreshRejected(refreshed.error)) return signOutAndThrow();
        throw new ApiError(0, 'offline', OFFLINE_MESSAGE);
      }
      token = refreshed.data.session?.access_token ?? null;
      if (!token) return signOutAndThrow();
    }
    res = await send(path, init, token);
    if (res.status === 401) return signOutAndThrow();
  }

  if (!res.ok) throw await failure(res);
  return (await readJson(res)) as T;
}
