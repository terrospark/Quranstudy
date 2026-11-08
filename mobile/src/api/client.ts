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

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  let res = await send(path, init, data.session?.access_token ?? null);

  if (res.status === 401) {
    const refreshed = await supabase.auth.refreshSession();
    const token = refreshed.error ? null : (refreshed.data.session?.access_token ?? null);
    if (token) res = await send(path, init, token);
    if (!token || res.status === 401) {
      await supabase.auth.signOut();
      throw new ApiError(401, 'unauthorized', 'Please sign in again.');
    }
  }

  if (!res.ok) throw await failure(res);
  return (await readJson(res)) as T;
}
