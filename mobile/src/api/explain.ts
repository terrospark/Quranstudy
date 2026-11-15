import { skipToken, useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { api } from './client';
import { ApiError } from './errors';
import { streamExplanation, type WordExplanation } from './explainStream';

// "Explain this word": a short AI note on a word's root and form, stored on the server and
// shared by everyone (spec 2026-11-15-explain-word-design.md). The note streams in while the
// model writes it, so the sheet fills up instead of waiting on a spinner.

export { parseExplanation, type WordExplanation } from './explainStream';

const explanationKey = (location: string) => ['words', 'explanation', location];
const explainKey = (location: string) => ['words', 'explain', location];

/** Notes being written right now, kept outside React so a closed sheet does not lose them. */
const partials = new Map<string, string>();
const partialListeners = new Map<string, Set<() => void>>();

function setPartial(location: string, text: string) {
  if (text) partials.set(location, text);
  else partials.delete(location);
  for (const listener of partialListeners.get(location) ?? []) listener();
}

/** The text the model has written so far for this word, or '' when nothing is streaming. */
export function useExplainPartial(location: string): string {
  const [text, setText] = useState(() => partials.get(location) ?? '');
  useEffect(() => {
    const update = () => setText(partials.get(location) ?? '');
    update();
    const listeners = partialListeners.get(location) ?? new Set<() => void>();
    partialListeners.set(location, listeners);
    listeners.add(update);
    return () => {
      listeners.delete(update);
      if (listeners.size === 0) partialListeners.delete(location);
    };
  }, [location]);
  return text;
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
    mutationFn: async () => {
      setPartial(location, '');
      return streamExplanation(location, {
        onDelta: (text) => setPartial(location, (partials.get(location) ?? '') + text),
        onReset: () => setPartial(location, ''),
      });
    },
    // On the hook, not on mutate(), so it still runs when the sheet closed before the answer came.
    onSuccess: (note) => {
      setPartial(location, '');
      if (note) qc.setQueryData(explanationKey(location), note);
    },
    onError: () => setPartial(location, ''),
  });
}

/** Flags the word's note as wrong; the note stays until someone removes it by hand. */
export const useReportExplanation = (location: string) =>
  useMutation({
    mutationFn: async () => {
      await api(`/v1/words/${location}/explanation/report`, { method: 'POST' });
    },
  });
