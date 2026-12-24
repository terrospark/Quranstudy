import { config } from '../config';
import { ApiError, GENERIC_MESSAGE, OFFLINE_MESSAGE } from './errors';
import { supabase } from './supabase';
import { takeBatched } from './batched';
import { useAuth } from '../state/auth';
import { resetSignedOutState } from '../state/reset';
import { isWeb } from '../platform/webPolicy';

export { ApiError };

export interface ApiInit {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** How long to wait before treating the request as offline; TIMEOUT_MS when absent. */
  timeoutMs?: number;
  /** Sent without saying who is asking: no session is read, sent or ended. */
  anonymous?: boolean;
}

/** A request with no answer by then is treated as offline. */
const TIMEOUT_MS = 10_000;

async function send(path: string, init: ApiInit, token: string | null): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  // One signal for both the caller's abort and our timeout.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs ?? TIMEOUT_MS);
  const onCallerAbort = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  else init.signal?.addEventListener('abort', onCallerAbort);
  try {
    return await fetch(`${config.apiBaseUrl}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
  } catch (e) {
    if (init.signal?.aborted) throw e;
    throw new ApiError(0, 'offline', OFFLINE_MESSAGE);
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', onCallerAbort);
  }
}

async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return undefined;
  }
}

async function failure(res: Response, read?: unknown): Promise<ApiError> {
  const body = read !== undefined ? read : await readJson(res);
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
  // A guest has no session to end; keep their local reading data.
  if (useAuth.getState().state === 'out') throw new ApiError(401, 'unauthorized', 'Please sign in to use this.');
  try {
    // A browser ends only its own session; the phone stays signed in. Phones keep the default.
    await (isWeb ? supabase.auth.signOut({ scope: 'local' }) : supabase.auth.signOut());
  } finally {
    resetSignedOutState();
  }
  throw new ApiError(401, 'unauthorized', 'Please sign in again.');
}

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  if ((init.method ?? 'GET') === 'GET') {
    // Start-up may have asked for this already, in one batch with the rest of Today. Anything but a
    // success is asked again on its own, so errors (and a 401's refresh) behave as they always did.
    const batched = await takeBatched(path);
    if (batched && batched.status >= 200 && batched.status < 300) return batched.body as T;
  }
  if (init.anonymous) {
    const res = await send(path, init, null);
    if (!res.ok) throw await failure(res);
    return (await readJson(res)) as T;
  }
  const { data } = await supabase.auth.getSession();
  const sentToken = data.session?.access_token ?? null;
  let res = await send(path, init, sentToken);

  if (res.status === 401) {
    // A wrong parent PIN on a child's phone is also a 401, but the session is fine: show the error.
    const body = await readJson(res);
    const err = await failure(res, body ?? {});
    if (err.code === 'wrong_pin') throw err;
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
