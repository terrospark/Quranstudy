import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import { ApiError } from './errors';

// "Explain this word": a short AI note on a word's root and form, stored on the server and
// shared by everyone (spec 2026-11-15-explain-word-design.md).

export interface WordExplanation {
  text: string;
  model: string;
}

/** The model can take up to 25 s on the server; the app's usual 10 s would give up first. */
const EXPLAIN_TIMEOUT_MS = 30_000;

const explanationKey = (location: string) => ['words', 'explanation', location];

/** The note in `{ explanation: { text, model } | null }`; null for none or anything malformed. */
export function parseExplanation(v: unknown): WordExplanation | null {
  const e =
    typeof v === 'object' && v !== null ? (v as Record<string, unknown>).explanation : undefined;
  if (typeof e !== 'object' || e === null) return null;
  const { text, model } = e as Record<string, unknown>;
  if (typeof text !== 'string' || text.trim() === '') return null;
  return { text, model: typeof model === 'string' ? model : '' };
}

/** True when the feature should not show at all: no AI key on the server, or nothing to explain. */
export function isExplainHidden(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    ((error.status === 503 && error.code === 'explain_not_configured') ||
      (error.status === 404 && (error.code === 'not_explainable' || error.code === 'not_found')))
  );
}

/** What went wrong when asking for a note, for the message the user sees. */
export function explainErrorKind(error: unknown): 'limit' | 'offline' | 'failed' {
  if (error instanceof ApiError && error.status === 429) return 'limit';
  if (error instanceof ApiError && error.status === 0) return 'offline';
  return 'failed';
}

/** Not worth retrying a hidden feature or any other 4xx; otherwise the app's usual rule. */
const retry = (count: number, error: unknown) =>
  !isExplainHidden(error) &&
  !(error instanceof ApiError && error.status >= 400 && error.status < 500) &&
  count < 2;

/** The stored note for a word, or null when nobody has asked for one yet. Never generates. */
export const useWordExplanation = (location: string, enabled = true) =>
  useQuery<WordExplanation | null>({
    queryKey: explanationKey(location),
    staleTime: Infinity,
    enabled: enabled && location !== '',
    retry,
    queryFn: async ({ signal }) =>
      parseExplanation(await api(`/v1/words/${location}/explanation`, { signal })),
  });

/** Asks for the note (stored, or generated now) and keeps it as the word's explanation. */
export function useExplainWord(location: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      parseExplanation(
        await api(`/v1/words/${location}/explanation`, {
          method: 'POST',
          timeoutMs: EXPLAIN_TIMEOUT_MS,
        }),
      ),
    onSuccess: (note) => {
      if (note) qc.setQueryData(explanationKey(location), note);
    },
  });
}

/** Flags the word's note as wrong; the note stays until someone removes it by hand. */
export const useReportExplanation = (location: string) =>
  useMutation({
    mutationFn: async () => {
      await api(`/v1/words/${location}/explanation/report`, { method: 'POST' });
    },
  });
