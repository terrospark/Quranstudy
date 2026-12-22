import { act, renderHook } from '@testing-library/react-native';

import { useTips } from '../../../state/tips';
import type { HintId } from '../catalog';
import { hintDid, resetAllHints, useHints } from '../store';
import { DONE_MS, QUIET_MS, useHint, useHintOn } from '../useHint';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const READER: HintId[] = ['reader.ayah', 'reader.listen', 'reader.mode', 'reader.surah', 'reader.page', 'reader.voice'];

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

function mount(opts: { eligible?: HintId[]; quiet?: boolean } = {}) {
  return renderHook((p: { eligible: HintId[]; quiet: boolean }) => useHint('reader', p), {
    initialProps: { eligible: opts.eligible ?? READER, quiet: opts.quiet ?? true },
  });
}

/** Watches the hook's own timers (the two delays it uses) so a test can ask whether one was left running. */
function watchTimers() {
  const made: { id: unknown; ms: number }[] = [];
  const cleared = new Set<unknown>();
  const realSet = global.setTimeout;
  const realClear = global.clearTimeout;
  jest.spyOn(global, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => {
    const id = realSet(fn, ms);
    if (ms === QUIET_MS || ms === DONE_MS) made.push({ id, ms: ms });
    return id;
  }) as typeof setTimeout);
  jest.spyOn(global, 'clearTimeout').mockImplementation(((id: never) => {
    cleared.add(id);
    realClear(id);
  }) as typeof clearTimeout);
  return { lastMade: (ms: number) => made.filter((m) => m.ms === ms).pop(), cleared };
}

beforeEach(() => {
  jest.useFakeTimers();
  resetAllHints();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

describe('useHint', () => {
  it('shows nothing until the person has been quiet for QUIET_MS, then the first eligible hint', async () => {
    const { result } = await mount();
    expect(result.current.hint).toBeNull();
    await advance(QUIET_MS - 1);
    expect(result.current.hint).toBeNull();
    await advance(1);
    expect(result.current.hint).toBe('reader.ayah');
    expect(result.current.phase).toBe('show');
  });

  it('waits for both stores to load; a long-time user (old tip seen) starts at the second Reader hint', async () => {
    useTips.setState({ seen: ['reader'] });
    let finish: () => void = () => {};
    let loaded = false;
    jest.spyOn(useHints.persist, 'hasHydrated').mockImplementation(() => loaded);
    jest.spyOn(useHints.persist, 'onFinishHydration').mockImplementation((cb) => {
      finish = () => cb(useHints.getState());
      return () => {};
    });
    const { result } = await mount();
    await advance(10_000);
    expect(result.current.hint).toBeNull();
    loaded = true;
    await act(async () => finish());
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
  });

  it('shows the hint once the stores have loaded when the person is new', async () => {
    let loaded = false;
    let finish: () => void = () => {};
    jest.spyOn(useHints.persist, 'hasHydrated').mockImplementation(() => loaded);
    jest.spyOn(useHints.persist, 'onFinishHydration').mockImplementation((cb) => {
      finish = () => cb(useHints.getState());
      return () => {};
    });
    const { result } = await mount();
    await advance(10_000);
    expect(result.current.hint).toBeNull();
    loaded = true;
    await act(async () => finish());
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('hides at once when quiet ends, counts no skip, and brings the same hint back after QUIET_MS', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    await rerender({ eligible: READER, quiet: false });
    expect(result.current.hint).toBeNull();
    expect(useHints.getState().skips).toEqual({});
    await advance(5000);
    expect(result.current.hint).toBeNull();
    await rerender({ eligible: READER, quiet: true });
    expect(result.current.hint).toBeNull();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('a hint hidden by a busy moment does not use up the visit', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    for (let i = 0; i < 3; i++) {
      await rerender({ eligible: READER, quiet: false });
      await rerender({ eligible: READER, quiet: true });
      await advance(QUIET_MS);
    }
    expect(result.current.hint).toBe('reader.ayah');
    // Finish it, then the second pick is still allowed (MAX_PER_VISIT is 2, ayah counted once).
    await act(async () => hintDid('reader.ayah'));
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
  });

  it('shows the tick for DONE_MS when the current hint is done, then nothing, then the next after QUIET_MS', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.hint).toBe('reader.ayah');
    expect(result.current.phase).toBe('done');
    await advance(DONE_MS - 1);
    expect(result.current.hint).toBe('reader.ayah');
    await advance(1);
    expect(result.current.hint).toBeNull();
    await advance(QUIET_MS - 1);
    expect(result.current.hint).toBeNull();
    await advance(1);
    expect(result.current.hint).toBe('reader.listen');
    expect(result.current.phase).toBe('show');
  });

  it('own tap ends the quiet moment while the bubble is up: the tick still shows for DONE_MS', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    // One event: the tap does the thing and turns quiet off.
    await act(async () => {
      hintDid('reader.ayah');
      await rerender({ eligible: READER, quiet: false });
    });
    expect(result.current.phase).toBe('done');
    expect(result.current.hint).toBe('reader.ayah');
    await advance(DONE_MS - 1);
    expect(result.current.hint).toBe('reader.ayah');
    await advance(1);
    expect(result.current.hint).toBeNull();
  });

  it('hidden by a busy moment, then done: no tick, and the next hint can come after quiet', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    await rerender({ eligible: READER, quiet: false });
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.hint).toBeNull();
    expect(result.current.phase).toBe('show');
    await rerender({ eligible: READER, quiet: true });
    await advance(QUIET_MS - 1);
    expect(result.current.hint).toBeNull();
    await advance(1);
    expect(result.current.hint).toBe('reader.listen');
    expect(result.current.phase).toBe('show');
  });

  it('done while not yet shown again after a re-quiet: no tick', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    await rerender({ eligible: READER, quiet: false });
    await rerender({ eligible: READER, quiet: true });
    await advance(QUIET_MS - 100);
    expect(result.current.hint).toBeNull();
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.hint).toBeNull();
    expect(result.current.phase).toBe('show');
    await advance(100);
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
  });

  it('done while its control is not eligible: no tick, and the next hint can come', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    await rerender({ eligible: READER.filter((id) => id !== 'reader.ayah'), quiet: true });
    expect(result.current.hint).toBeNull();
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.hint).toBeNull();
    expect(result.current.phase).toBe('show');
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
  });

  it('a hint that leaves the eligible list and comes back waits the quiet time again', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    await rerender({ eligible: READER.filter((id) => id !== 'reader.ayah'), quiet: true });
    expect(result.current.hint).toBeNull();
    await advance(QUIET_MS * 2);
    await rerender({ eligible: READER, quiet: true });
    expect(result.current.hint).toBeNull();
    await advance(QUIET_MS - 1);
    expect(result.current.hint).toBeNull();
    await advance(1);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('in phase show, quiet turning false hides the hint at once (no tick, no skip)', async () => {
    const { result, rerender } = await mount();
    await advance(QUIET_MS);
    await rerender({ eligible: READER, quiet: false });
    expect(result.current.hint).toBeNull();
    expect(result.current.phase).toBe('show');
    expect(useHints.getState().skips).toEqual({});
  });

  it('doing a different hint while one is showing records it, leaves the visible one alone, and never shows it later', async () => {
    const eligible: HintId[] = ['reader.listen', 'reader.mode', 'reader.surah'];
    useHints.getState().did('reader.ayah');
    const { result, rerender } = await mount({ eligible: ['reader.mode', 'reader.surah'] });
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.mode');
    await act(async () => hintDid('reader.listen'));
    expect(result.current.hint).toBe('reader.mode');
    expect(result.current.phase).toBe('show');
    expect(useHints.getState().done).toContain('reader.listen');
    await rerender({ eligible, quiet: true });
    expect(result.current.hint).toBe('reader.mode');
    await act(async () => hintDid('reader.mode'));
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.surah');
  });

  it('notNow counts one skip, hides for the rest of the mount', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
    await act(async () => result.current.notNow());
    expect(result.current.hint).toBeNull();
    expect(useHints.getState().skips).toEqual({ 'reader.ayah': 1 });
    await advance(60_000);
    expect(result.current.hint).toBeNull();
  });

  it('stopAll hides at once and nothing appears until resetAllHints', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    await act(async () => result.current.stopAll());
    expect(result.current.hint).toBeNull();
    expect(useHints.getState().stopped).toBe(true);
    await advance(60_000);
    expect(result.current.hint).toBeNull();
    await act(async () => resetAllHints());
    // Settings is another screen: coming back is a new visit, and every hint is back.
    const again = await mount();
    await advance(QUIET_MS);
    expect(again.result.current.hint).toBe('reader.ayah');
  });

  it('show tips again brings hints back on a screen that stayed open after Not now', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    await act(async () => result.current.notNow());
    expect(result.current.hint).toBeNull();
    // Settings opened over this screen: the screen never unmounted.
    await act(async () => resetAllHints());
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('show tips again starts the count of two again on a screen that stayed open', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    await act(async () => hintDid('reader.ayah'));
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
    await act(async () => hintDid('reader.listen'));
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(result.current.hint).toBeNull();
    await act(async () => resetAllHints());
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('stopAll hides the tick too', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.phase).toBe('done');
    await act(async () => result.current.stopAll());
    expect(result.current.hint).toBeNull();
  });

  it('a hint done before it was ever shown is never shown', async () => {
    hintDid('reader.ayah');
    hintDid('reader.listen');
    const { result } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.mode');
  });

  it('a long-time user (old tip seen, new store empty) is not told to tap an ayah again, and gets the rest', async () => {
    useTips.setState({ seen: ['reader'] });
    const { result } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
  });

  it('show tips again after skip tips brings every hint back, also for someone with only the old store', async () => {
    useTips.setState({ seen: ['reader'] });
    useHints.getState().stopAll();
    resetAllHints();
    const { result } = await mount();
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.ayah');
  });

  it('shows at most two hints in one visit', async () => {
    const { result } = await mount();
    await advance(QUIET_MS);
    await act(async () => hintDid('reader.ayah'));
    await advance(DONE_MS);
    await advance(QUIET_MS);
    expect(result.current.hint).toBe('reader.listen');
    await act(async () => hintDid('reader.listen'));
    await advance(DONE_MS);
    await advance(QUIET_MS * 3);
    expect(result.current.hint).toBeNull();
  });

  it('reports progress over the eligible hints', async () => {
    hintDid('reader.ayah');
    hintDid('tafsir.size');
    const { result } = await mount({ eligible: ['reader.ayah', 'reader.listen', 'reader.mode'] });
    expect(result.current.progress).toEqual({ done: 1, total: 3 });
  });

  it('clears the quiet timer on unmount, so nothing updates afterwards', async () => {
    const timers = watchTimers();
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = await mount();
    await advance(QUIET_MS - 100);
    const pending = timers.lastMade(QUIET_MS);
    expect(pending).toBeDefined();
    await unmount();
    expect(timers.cleared.has(pending!.id)).toBe(true);
    await advance(QUIET_MS * 3);
    expect(errors).not.toHaveBeenCalled();
  });

  it('clears the done timer on unmount too', async () => {
    const timers = watchTimers();
    const errors = jest.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = await mount();
    await advance(QUIET_MS);
    await act(async () => hintDid('reader.ayah'));
    const pending = timers.lastMade(DONE_MS);
    expect(pending).toBeDefined();
    await unmount();
    expect(timers.cleared.has(pending!.id)).toBe(true);
    await advance(DONE_MS * 3);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe('useHintOn', () => {
  function mountBoth() {
    return renderHook(
      () => {
        const h = useHint('reader', { eligible: READER, quiet: true });
        return { h, on: useHintOn('reader.ayah'), onListen: useHintOn('reader.listen') };
      },
    );
  }

  it('is true only while that hint is on screen in phase show', async () => {
    const { result } = await mountBoth();
    expect(result.current.on).toBe(false);
    await advance(QUIET_MS);
    expect(result.current.on).toBe(true);
    expect(result.current.onListen).toBe(false);
    await act(async () => hintDid('reader.ayah'));
    expect(result.current.on).toBe(false);
  });

  it('is cleared on unmount', async () => {
    const first = await mountBoth();
    await advance(QUIET_MS);
    expect(first.result.current.on).toBe(true);
    await first.unmount();
    const probe = await renderHook(() => useHintOn('reader.ayah'));
    expect(probe.result.current).toBe(false);
  });
  it('a second hook mounting or unmounting leaves the first one\'s hint in the slot', async () => {
    const first = await renderHook(() => ({
      h: useHint('reader', { eligible: READER, quiet: true }),
      on: useHintOn('reader.ayah'),
    }));
    await advance(QUIET_MS);
    expect(first.result.current.on).toBe(true);
    const second = await renderHook(() => useHint('tafsir', { eligible: ['tafsir.size'], quiet: false }));
    expect(first.result.current.on).toBe(true);
    await second.unmount();
    expect(first.result.current.on).toBe(true);
  });
  it('after a second instance shows and unmounts, the first instance\'s hint is back in the slot', async () => {
    const first = await renderHook(() => ({
      h: useHint('reader', { eligible: ['reader.ayah'], quiet: true }),
      on: useHintOn('reader.ayah'),
    }));
    await advance(QUIET_MS);
    expect(first.result.current.on).toBe(true);
    const second = await renderHook(() => useHint('tafsir', { eligible: ['tafsir.size'], quiet: true }));
    await advance(QUIET_MS);
    expect(second.result.current.hint).toBe('tafsir.size');
    expect(first.result.current.h.hint).toBe('reader.ayah');
    await second.unmount();
    expect(first.result.current.h.hint).toBe('reader.ayah');
    expect(first.result.current.on).toBe(true);
  });
});
