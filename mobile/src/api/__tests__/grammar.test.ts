import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook } from '@testing-library/react-native';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { createElement, type ReactNode } from 'react';
import { waitFor } from '../../test-utils/waitFor';
import { api } from '../client';
import {
  grammarCatalogKey,
  grammarProgressKey,
  parseGrammarCatalog,
  parseGrammarProgress,
  useGrammarCatalog,
  useGrammarProgress,
  useReviewGrammarItem,
} from '../grammar';

jest.mock('../client', () => {
  class ApiError extends Error {}
  return { api: jest.fn(), ApiError };
});
jest.mock('../supabase', () => ({}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => null),
  setItem: jest.fn(async () => undefined),
  removeItem: jest.fn(async () => undefined),
}));

const apiMock = api as jest.Mock;
let qc: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: qc }, children);

beforeEach(() => {
  qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false, gcTime: 0 } },
  });
  apiMock.mockReset();
});
afterEach(() => {
  cleanup();
  qc.clear();
});

const invented = { kind: 'invented' };
const base = { topic: 'nouns', prompt: 'Pick one', explanation: 'Because.', source: invented };
const example = { arabic: 'كِتَابٌ', english: 'a book' };
const topic = (id: string, level: string, order: number) => ({
  id, level, order, title: id, arabicTerm: 'اسم', transliteration: 'ism', rule: 'A rule.', examples: [example, example],
});

const mc = { ...base, id: 'nouns.01', type: 'multiple_choice', arabic: 'ذَهَبَ', options: ['a', 'b', 'c'], answer: 2 };
const tap = { ...base, id: 'nouns.02', type: 'tap_word', words: ['a', 'b'], answer: 1 };
const ending = { ...base, id: 'nouns.03', type: 'choose_ending', arabic: 'الْكِتَابُ ____', options: ['a', 'b'], answer: 0 };
const build = { ...base, id: 'nouns.04', type: 'build_sentence', english: 'The boy', tokens: ['a', 'b', 'c'] };
const root = { ...base, id: 'nouns.05', type: 'find_root', word: 'كَتَبَ', options: ['كتب', 'تبك'], answer: 0 };
const fatihah = { kind: 'quran', chapter: 1, verse: 5 };
const onMushafMc = { ...base, id: 'nouns.06', type: 'multiple_choice', mushaf: { marked: 2 }, options: ['a', 'b'], answer: 1, source: fatihah };
const tapMushaf = { ...base, id: 'nouns.07', type: 'tap_mushaf', wordCount: 4, answer: 1, source: fatihah };

describe('parseGrammarCatalog', () => {
  it('parses every item type and indexes items by id', () => {
    const c = parseGrammarCatalog({ version: 3, topics: [topic('nouns', 'beginner', 1)], items: [mc, tap, ending, build, root, onMushafMc, tapMushaf] });
    expect(c.version).toBe(3);
    expect(c.items.map((i) => i.type)).toEqual([
      'multiple_choice', 'tap_word', 'choose_ending', 'build_sentence', 'find_root', 'multiple_choice', 'tap_mushaf',
    ]);
    expect(c.byId.get('nouns.05')).toEqual(root);
    expect(c.byId.get('nouns.06')).toEqual(onMushafMc);
    expect(c.byId.get('nouns.07')).toEqual(tapMushaf);
    expect(c.byId.get('nouns.01')).toEqual(mc);
    expect(c.topics[0]).toEqual(topic('nouns', 'beginner', 1));
  });

  it('drops each invalid item kind without throwing and keeps the valid ones', () => {
    const bad = [
      { ...mc, id: 'bad.01', answer: 3 }, // answer out of range
      { ...mc, id: 'bad.02', options: ['a'] }, // too few options
      { ...mc, id: 'bad.03', options: ['a', 'a'] }, // duplicate options
      { ...mc, id: 'bad.04', arabic: 5 }, // wrong optional type
      { ...tap, id: 'bad.05', answer: 2 },
      { ...tap, id: 'bad.06', words: undefined },
      { ...ending, id: 'bad.07', arabic: undefined },
      { ...ending, id: 'bad.08', answer: -1 },
      { ...build, id: 'bad.09', tokens: ['only'] },
      { ...build, id: 'bad.10', english: '' },
      { ...root, id: 'bad.11', word: undefined },
      { ...root, id: 'bad.12', answer: 1.5 },
      { ...mc, id: 'bad.13', type: 'fill_gap' }, // unknown type
      { ...mc, id: 'bad.14', explanation: '' },
      { ...mc, id: 'bad.15', source: { kind: 'quran', chapter: 1 } },
      { ...mc, id: 'bad.16', source: undefined },
      null,
      'nope',
      [],
    ];
    const c = parseGrammarCatalog({ version: 1, topics: [], items: [mc, ...bad, build] });
    expect(c.items.map((i) => i.id)).toEqual(['nouns.01', 'nouns.04']);
    expect([...c.byId.keys()]).toEqual(['nouns.01', 'nouns.04']);
  });

  it('drops topics with missing fields and sorts the rest by level then order', () => {
    const c = parseGrammarCatalog({
      version: 1,
      items: [],
      topics: [
        topic('verbs-b', 'intermediate', 1),
        topic('verbs', 'beginner', 2),
        { ...topic('no-rule', 'beginner', 3), rule: undefined },
        { ...topic('one-example', 'beginner', 4), examples: [example] },
        { ...topic('odd-level', 'expert', 5) },
        topic('nouns', 'beginner', 1),
        topic('verbs-c', 'intermediate', 0),
      ],
    });
    expect(c.topics.map((t) => t.id)).toEqual(['nouns', 'verbs', 'verbs-c', 'verbs-b']);
  });

  it('returns an empty catalog for null and garbage', () => {
    for (const input of [null, undefined, 'text', 7, [], {}, { topics: 'x', items: 5 }]) {
      const c = parseGrammarCatalog(input);
      expect(c).toEqual({ version: 0, topics: [], items: [], byId: new Map() });
    }
  });
});

describe('parseGrammarProgress', () => {
  it('reads topic counts and started items', () => {
    expect(
      parseGrammarProgress({
        topics: [{ topic: 'nouns', new: 4, learning: 2, mastered: 1 }, { topic: 'verbs', learning: 'x' }, { new: 1 }],
        items: [
          { item_id: 'nouns.01', state: 'mastered', due_on: '2026-12-01' },
          { item_id: 'nouns.02', state: 'new', due_on: '2026-12-01' },
          { state: 'learning' },
        ],
      }),
    ).toEqual({
      topics: { nouns: { new: 4, learning: 2, mastered: 1 }, verbs: { new: 0, learning: 0, mastered: 0 } },
      items: { 'nouns.01': { state: 'mastered', dueOn: '2026-12-01' } },
    });
  });

  it('returns empty progress for null and garbage', () => {
    for (const input of [null, undefined, 'text', 7, [], {}, { topics: 'x', items: 5 }]) {
      expect(parseGrammarProgress(input)).toEqual({ topics: {}, items: {} });
    }
  });
});

describe('hooks', () => {
  it('useGrammarCatalog fetches /v1/grammar and caches under the catalog key for an hour', async () => {
    apiMock.mockResolvedValueOnce({ version: 2, topics: [topic('nouns', 'beginner', 1)], items: [mc] });
    const { result } = await renderHook(() => useGrammarCatalog(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock).toHaveBeenCalledWith('/v1/grammar?forms=mushaf', expect.anything());
    expect(result.current.data?.items).toHaveLength(1);
    expect(qc.getQueryCache().find({ queryKey: grammarCatalogKey })?.observers[0]?.options.staleTime).toBe(3_600_000);
  });

  it('useGrammarProgress waits for a learner, then loads their progress', async () => {
    const idle = await renderHook(() => useGrammarProgress(null), { wrapper });
    expect(idle.result.current.fetchStatus).toBe('idle');
    expect(apiMock).not.toHaveBeenCalled();

    apiMock.mockResolvedValueOnce({ topics: [{ topic: 'nouns', new: 1, learning: 0, mastered: 0 }], items: [] });
    const { result } = await renderHook(() => useGrammarProgress('L1'), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/grammar/progress', expect.anything());
    expect(result.current.data?.topics.nouns).toEqual({ new: 1, learning: 0, mastered: 0 });
  });

  it('useReviewGrammarItem posts the first check, then refreshes progress', async () => {
    apiMock.mockResolvedValueOnce({ item_id: 'nouns.01', state: 'learning', due_on: '2026-11-25' });
    const spy = jest.spyOn(qc, 'invalidateQueries');
    const { result } = await renderHook(() => useReviewGrammarItem('L1'), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ itemId: 'q.nouns.1:5:2', correctFirstTry: true, usedHint: false, requestId: 'req-1' });
    });
    expect(apiMock).toHaveBeenCalledWith('/v1/learners/L1/grammar/items/q.nouns.1%3A5%3A2/review', {
      method: 'POST',
      body: { correct_first_try: true, used_hint: false, request_id: 'req-1', date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) },
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: grammarProgressKey('L1') });
  });

  it('useReviewGrammarItem refuses to send without a learner and surfaces server errors', async () => {
    const none = await renderHook(() => useReviewGrammarItem(null), { wrapper });
    await act(async () => {
      await expect(none.result.current.mutateAsync({ itemId: 'nouns.01', correctFirstTry: true, usedHint: false, requestId: 'r' })).rejects.toThrow();
    });
    expect(apiMock).not.toHaveBeenCalled();

    apiMock.mockRejectedValueOnce(new Error('conflict'));
    const { result } = await renderHook(() => useReviewGrammarItem('L1'), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync({ itemId: 'nouns.01', correctFirstTry: false, usedHint: true, requestId: 'r2' })).rejects.toThrow('conflict');
    });
  });

  it('drops a Quran item with retyped Arabic: Quran words come only from the Mushaf', () => {
    const typed = { ...mc, id: 'nouns.08', source: fatihah };
    const typedRoot = { ...root, id: 'q.nouns.1:5:2', source: fatihah };
    const tapOutOfRange = { ...tapMushaf, id: 'nouns.09', answer: 4 };
    const c = parseGrammarCatalog({ version: 1, topics: [topic('nouns', 'beginner', 1)], items: [typed, typedRoot, tapOutOfRange, tapMushaf] });
    expect(c.items.map((i) => i.id)).toEqual(['nouns.07']);
  });

  it('keeps every topic and Learner-visible item of the real server bank', () => {
    const dir = join(__dirname, '../../../../server/content/grammar');
    const { version, topics } = JSON.parse(readFileSync(join(dir, 'topics.json'), 'utf8'));
    const items = readdirSync(join(dir, 'items'))
      .filter((f) => f.endsWith('.json'))
      .sort()
      .flatMap((f) => JSON.parse(readFileSync(join(dir, 'items', f), 'utf8')) as unknown[]);
    expect(items.length).toBeGreaterThan(0);
    // The server serves invented items and Quran items drawn on the Mushaf (isLearnerVisible).
    const visible = (items as { source: { kind: string }; type: string; mushaf?: unknown }[]).filter(
      (i) => i.source.kind !== 'quran' || i.type === 'tap_mushaf' || (i.type === 'multiple_choice' && i.mushaf),
    );
    const catalog = parseGrammarCatalog({ version, topics, items: visible });
    expect(catalog.topics).toHaveLength(topics.length);
    expect(catalog.items).toHaveLength(visible.length);
    expect(catalog.byId.size).toBe(visible.length);
    expect(catalog.items.filter((i) => i.source.kind === 'quran').map((i) => i.id).sort()).toEqual([
      'cases.02', 'cases.10', 'naat.11', 'nominal-sentence.06', 'verb-tenses.11', 'word-types.13',
    ]);
  });
});
