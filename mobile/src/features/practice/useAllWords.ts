import { router } from '../../navigation/router';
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
  const [pos, setPos] = useState<NonNullable<WordsFilter['pos']>>('all');
  const [sort, setSort] = useState<NonNullable<WordsFilter['sort']>>('frequency');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [query]);

  const words = useVocabWords(learnerId, { state: filter, q: debounced || undefined, pos, sort });
  const list: VocabWord[] = words.data?.pages.flatMap((p) => p.words) ?? [];

  return {
    query,
    setQuery,
    filter,
    setFilter,
    pos,
    setPos,
    sort,
    setSort,
    words: list,
    isLoading: words.isLoading,
    total: words.data?.pages[0]?.total ?? 0,
    topShare: words.data?.pages[0]?.topShare,
    /** Another page exists to load. */
    hasMore: !!words.hasNextPage,
    error: words.error,
    retry: () => void words.refetch(),
    /** The next page, once: nothing without a next page or while one is loading. */
    loadMore: () => {
      if (words.hasNextPage && !words.isFetchingNextPage) void words.fetchNextPage();
    },
    back: () => (router.canGoBack() ? router.back() : router.replace('/learn')),
  };
}
