import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useActiveLearnerId } from '../../api/queries';
import { useVocabWords, type VocabWord, type WordsFilter } from '../../api/vocab';

const DEBOUNCE_MS = 300;

/** All words: the debounced search, the state filter and the paged list. */
export function useAllWords() {
  const learnerId = useActiveLearnerId();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filter, setFilter] = useState<WordsFilter['state']>('all');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  const words = useVocabWords(learnerId, { state: filter, q: debounced || undefined });
  const list: VocabWord[] = words.data?.pages.flatMap((p) => p.words) ?? [];

  return {
    query,
    setQuery,
    filter,
    setFilter,
    words: list,
    total: words.data?.pages[0]?.total ?? 0,
    /** Another page exists to load. */
    hasMore: !!words.hasNextPage,
    error: words.error,
    retry: () => void words.refetch(),
    /** The next page, once: nothing without a next page or while one is loading. */
    loadMore: () => {
      if (words.hasNextPage && !words.isFetchingNextPage) void words.fetchNextPage();
    },
    back: () => (router.canGoBack() ? router.back() : router.replace('/memorize')),
  };
}
