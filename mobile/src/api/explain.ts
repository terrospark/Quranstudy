import { skipToken, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
const explainKey = (location: string) => ['words', 'explain', location];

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

/**
 * The note an explain request brought back this session, or null. Never asks the server: nothing is
 * shown until the user taps (a closed and reopened sheet still finds the answer here).
 */
export const useExplainedNote = (location: string): WordExplanation | null =>
  useQuery<WordExplanation | null>({
    queryKey: explanationKey(location),
    queryFn: skipToken,
    staleTime: Infinity,
  }).data ?? null;

/** True while an explain request for this word is in flight, even one sent from a sheet since closed. */
export const useIsExplaining = (location: string) =>
  useIsMutating({ mutationKey: explainKey(location) }) > 0;

/** Asks for the note (stored, or generated now) and keeps it as the word's explanation. */
export function useExplainWord(location: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: explainKey(location),
    mutationFn: async () =>
      parseExplanation(
        await api(`/v1/words/${location}/explanation`, {
          method: 'POST',
          timeoutMs: EXPLAIN_TIMEOUT_MS,
        }),
      ),
    // On the hook, not on mutate(), so it still runs when the sheet closed before the answer came.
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
