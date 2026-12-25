import { act, renderHook } from '@testing-library/react-native';
import { page3Passage } from '../../../test-utils/page3';
import { useReciteChoice } from '../reciteChoice';
import { shortened, useReciteEnding } from '../useReciteEnding';
import type { ReciteChoiceView } from '../useRecitePassage';

const ready = (from: number, to: number): ReciteChoiceView => {
  const passage = page3Passage(from, to);
  return { status: 'ready', passage, range: { chapter: passage.chapter, from, to }, chosen: null, retry: jest.fn() };
};
const without = (status: 'loading' | 'error', from: number, to: number): ReciteChoiceView => ({ ...ready(from, to), status, passage: null });
/**
 * As in the app, what is found follows the amount in the store in the same render: `found` answers the
 * suggestion, `after` answers a chosen end.
 */
let after: ReciteChoiceView | null = null;
const start = (found: ReciteChoiceView) =>
  renderHook(
    (p: ReciteChoiceView) => {
      const amount = useReciteChoice((s) => s.amount);
      return useReciteEnding(amount && after ? after : p);
    },
    { initialProps: found },
  );

beforeEach(() => {
  after = null;
  useReciteChoice.setState({ chapter: null, amount: null });
});

it('nothing to show until the first passage arrives', async () => {
  const { result } = await start(without('loading', 8, 9));
  expect(result.current).toEqual({ passage: null, ending: null });
});

it('a background refresh never replaces the passage on screen', async () => {
  const { result, rerender } = await start(ready(8, 9));
  await rerender(ready(10, 12));
  expect(result.current.passage).toMatchObject({ from: 8, to: 9 });
});

it('ending at an ayah keeps the start and counts to that ayah', async () => {
  const { result } = await start(ready(8, 9));
  after = ready(8, 12);
  await act(async () => result.current.ending!.onEnd(12));
  const chapter = result.current.passage!.chapter;
  expect(useReciteChoice.getState().amount).toEqual({ unit: 'ayat', count: 5, from: { chapter, verse: 8 } });
  expect(result.current.passage!.to).toBe(12);
  expect(result.current.ending).toMatchObject({ stop: 12, state: 'ready', moved: true });
});

it('while the new ayat load, the old passage stays and the new end is already named', async () => {
  const { result, rerender } = await start(ready(8, 9));
  after = without('loading', 8, 12);
  await act(async () => result.current.ending!.onEnd(12));
  expect(result.current.passage!.to).toBe(9);
  expect(result.current.ending).toMatchObject({ stop: 12, state: 'pending' });
  after = ready(8, 12);
  await rerender(ready(8, 9));
  expect(result.current.passage!.to).toBe(12);
  expect(result.current.ending!.state).toBe('ready');
});

it('a sooner end needs no loading', async () => {
  const { result } = await start(ready(8, 12));
  after = without('loading', 8, 9);
  await act(async () => result.current.ending!.onEnd(9));
  expect(result.current.passage!.ayat).toHaveLength(2);
  expect(result.current.ending!.state).toBe('ready');
});

it('an end that fails to load goes back to the last one and says so, until the next tap', async () => {
  const { result } = await start(ready(8, 9));
  after = without('error', 8, 12);
  await act(async () => result.current.ending!.onEnd(12));
  expect(useReciteChoice.getState().amount).toBeNull();
  expect(result.current.passage!.to).toBe(9);
  expect(result.current.ending).toMatchObject({ stop: 9, state: 'failed' });
  after = ready(8, 10);
  await act(async () => result.current.ending!.onEnd(10));
  expect(result.current.passage!.to).toBe(10);
  expect(result.current.ending!.state).toBe('ready');
});

it('once begun, nothing replaces the passage: not a tap in the same moment, nor ayat that arrive late', async () => {
  const { result, rerender } = await start(ready(8, 9));
  after = without('loading', 8, 12);
  await act(async () => {
    const e = result.current.ending!;
    e.onEnd(12);
    e.onBegin();
    e.onEnd(11);
  });
  after = ready(8, 12);
  await rerender(ready(8, 9));
  expect(result.current.passage!.to).toBe(9);
  expect(result.current.ending).toMatchObject({ stop: 9, state: 'ready' });
  // The card must not go on naming an end this recitation never took.
  expect(useReciteChoice.getState().amount).toBeNull();
  await act(async () => useReciteChoice.getState().setAmount({ unit: 'ayat', count: 5 }));
  expect(result.current.passage!.to).toBe(9);
});

it('shortened only cuts the end of the same start', () => {
  const p = page3Passage(8, 12);
  expect(shortened(p, p.chapter, 8, 10)?.ayat).toHaveLength(3);
  expect(shortened(p, p.chapter, 9, 10)).toBeNull();
  expect(shortened(p, p.chapter, 8, 13)).toBeNull();
  expect(shortened(p, p.chapter + 1, 8, 10)).toBeNull();
});
