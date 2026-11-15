import { config } from '../config';
import { api } from './client';
import { ApiError, OFFLINE_MESSAGE } from './errors';
import { supabase } from './supabase';

// Streaming transport for "Explain this word": the server sends the note as the model writes it,
// one server-sent event per piece. RN's fetch cannot read a response as it arrives, so this uses
// XMLHttpRequest, whose `responseText` grows in `onprogress`; it works in Expo Go and on web.

export interface WordExplanation {
  text: string;
  model: string;
}

export interface ExplainStreamHandlers {
  /** Each new piece of the note, in order. */
  onDelta?: (text: string) => void;
  /** The model's first try was rejected; the note starts again from nothing. */
  onReset?: () => void;
}

/** How long the stream may go silent before the request counts as offline. */
export const EXPLAIN_TIMEOUT_MS = 90_000;

/** The note in `{ explanation: { text, model } | null }`; null for none or anything malformed. */
export function parseExplanation(v: unknown): WordExplanation | null {
  const e =
    typeof v === 'object' && v !== null ? (v as Record<string, unknown>).explanation : undefined;
  if (typeof e !== 'object' || e === null) return null;
  const { text, model } = e as Record<string, unknown>;
  if (typeof text !== 'string' || text.trim() === '') return null;
  return { text, model: typeof model === 'string' ? model : '' };
}

export interface SseEvent {
  event: string;
  data: string;
}

/** Every complete event in `buffer`, and what is left of an unfinished one. */
export function readSseEvents(buffer: string): { events: SseEvent[]; rest: string } {
  const events: SseEvent[] = [];
  let rest = buffer.replace(/\r\n/g, '\n');
  for (;;) {
    const end = rest.indexOf('\n\n');
    if (end < 0) break;
    const frame = rest.slice(0, end);
    rest = rest.slice(end + 2);
    let event = 'message';
    const data: string[] = [];
    for (const line of frame.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) data.push(line.slice(5).trim());
    }
    if (data.length > 0) events.push({ event, data: data.join('\n') });
  }
  return { events, rest };
}

/** The server's error body as the same ApiError every other request throws. */
function failure(status: number, body: string): ApiError {
  try {
    const parsed = JSON.parse(body) as { error?: { code?: string; message?: string } };
    const code = parsed.error?.code;
    const message = parsed.error?.message;
    return new ApiError(status, code, status < 500 && message ? message : undefined);
  } catch {
    return new ApiError(status);
  }
}

/**
 * Asks for the word's note, calling `handlers` as the text arrives. Resolves with the checked,
 * stored note — or with a stored one straight away. Falls back to the plain request on a 401,
 * so a stale token is refreshed exactly as `api()` does.
 */
export function streamExplanation(
  location: string,
  handlers: ExplainStreamHandlers = {},
  signal?: AbortSignal,
): Promise<WordExplanation | null> {
  const path = `/v1/words/${location}/explanation`;
  return supabase.auth.getSession().then(({ data }) => {
    const token = data.session?.access_token ?? null;
    return new Promise<WordExplanation | null>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      let settled = false;
      let buffer = '';
      let seen = 0;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const stop = () => {
        clearTimeout(timer);
        xhr.onprogress = null;
        xhr.onloadend = null;
        xhr.onerror = null;
        signal?.removeEventListener('abort', onAbort);
      };
      const done = (finish: () => void) => {
        if (settled) return;
        settled = true;
        stop();
        finish();
      };
      const arm = () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          xhr.abort();
          done(() => reject(new ApiError(0, 'offline', OFFLINE_MESSAGE)));
        }, EXPLAIN_TIMEOUT_MS);
      };
      const onAbort = () => {
        xhr.abort();
        done(() => reject(new ApiError(0, 'offline', OFFLINE_MESSAGE)));
      };

      const handle = (events: SseEvent[]) => {
        for (const { event, data } of events) {
          let payload: Record<string, unknown>;
          try {
            payload = JSON.parse(data) as Record<string, unknown>;
          } catch {
            continue;
          }
          if (event === 'delta' && typeof payload.text === 'string') handlers.onDelta?.(payload.text);
          else if (event === 'reset') handlers.onReset?.();
          else if (event === 'note') {
            done(() => resolve(parseExplanation(payload)));
            return;
          } else if (event === 'error') {
            const status = typeof payload.status === 'number' ? payload.status : 502;
            const code = typeof payload.code === 'string' ? payload.code : undefined;
            const message = typeof payload.message === 'string' ? payload.message : undefined;
            done(() => reject(new ApiError(status, code, message)));
            return;
          }
        }
      };

      xhr.open('POST', `${config.apiBaseUrl}${path}`);
      xhr.setRequestHeader('Accept', 'text/event-stream');
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.onprogress = () => {
        if (settled) return;
        const chunk = xhr.responseText.slice(seen);
        seen = xhr.responseText.length;
        buffer += chunk;
        const { events, rest } = readSseEvents(buffer);
        buffer = rest;
        handle(events);
        if (!settled) arm();
      };
      xhr.onerror = () => done(() => reject(new ApiError(0, 'offline', OFFLINE_MESSAGE)));
      xhr.onloadend = () => {
        if (settled) return;
        const status = xhr.status;
        if (status === 200) {
          // A server that ends without a note left the answer incomplete.
          const { events, rest } = readSseEvents(`${buffer}\n\n`);
          buffer = rest;
          handle(events);
          done(() => reject(new ApiError(502, 'explain_failed')));
          return;
        }
        if (status === 401) {
          done(() => {
            api(path, { method: 'POST', timeoutMs: EXPLAIN_TIMEOUT_MS }).then(
              (body) => resolve(parseExplanation(body)),
              reject,
            );
          });
          return;
        }
        done(() => reject(failure(status, xhr.responseText)));
      };

      if (signal?.aborted) return onAbort();
      signal?.addEventListener('abort', onAbort);
      arm();
      xhr.send(null);
    });
  });
}
