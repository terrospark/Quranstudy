import { useCallback, useEffect, useState } from 'react';

/** How long typing must stop before the search is sent. */
export const SEARCH_WAIT_MS = 300;

/**
 * The query to send now, for what stands in the search field. While the Learner is still typing it is
 * empty and `waiting` is true, so an answer to an earlier query can never stand under a newer one.
 * An empty field is settled at once, and `settle` sends a query without the wait. This only reads the
 * field and never writes to it, so a word being composed by the keyboard is left alone.
 */
export function useSettledQuery(typed: string) {
  const query = typed.trim();
  const [settled, setSettled] = useState(query);
  const waiting = query !== '' && query !== settled;
  useEffect(() => {
    if (query === '' || query === settled) return;
    const timer = setTimeout(() => setSettled(query), SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [query, settled]);
  const settle = useCallback((text: string) => setSettled(text.trim()), []);
  return { query: waiting ? '' : query, waiting, settle };
}
