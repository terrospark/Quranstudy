import { act, renderHook } from '@testing-library/react-native';
import { COLLAPSE_DISTANCE, useCollapsingBar } from '../useCollapsingBar';

const scroll = (y: number) => ({ nativeEvent: { contentOffset: { x: 0, y } } }) as never;
const release = (v: number) => ({ nativeEvent: { velocity: { x: 0, y: v } } }) as never;

async function setup() {
  const h = await renderHook(() => useCollapsingBar());
  const call = async (fn: () => void) => act(async () => fn());
  return { h, call };
}

describe('useCollapsingBar', () => {
  it('starts expanded', async () => {
    const { h } = await setup();
    expect(h.result.current.collapsed).toBe(false);
  });

  it('collapses after the reader drags the text down past the distance, and expands on the way back up', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScrollBeginDrag());
    await call(() => h.result.current.onScroll(scroll(100)));
    await call(() => h.result.current.onScroll(scroll(100 + COLLAPSE_DISTANCE + 1)));
    expect(h.result.current.collapsed).toBe(true);
    await call(() => h.result.current.onScroll(scroll(100 + COLLAPSE_DISTANCE + 1 - COLLAPSE_DISTANCE - 1)));
    expect(h.result.current.collapsed).toBe(false);
  });

  it('ignores small jitter', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScrollBeginDrag());
    for (const y of [200, 210, 205, 212, 208]) await call(() => h.result.current.onScroll(scroll(y)));
    expect(h.result.current.collapsed).toBe(false);
  });

  it('ignores scrolls the reader did not make (the list following the recitation)', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScroll(scroll(300)));
    await call(() => h.result.current.onScroll(scroll(900)));
    expect(h.result.current.collapsed).toBe(false);
  });

  it('always shows at the top of the surah', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScrollBeginDrag());
    await call(() => h.result.current.onScroll(scroll(400)));
    await call(() => h.result.current.onScroll(scroll(500)));
    expect(h.result.current.collapsed).toBe(true);
    await call(() => h.result.current.onScroll(scroll(0)));
    expect(h.result.current.collapsed).toBe(false);
  });

  it('a release with no fling ends the reader’s scroll; momentum keeps it going until it stops', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScrollBeginDrag());
    await call(() => h.result.current.onScrollEndDrag(release(0)));
    await call(() => h.result.current.onScroll(scroll(500)));
    expect(h.result.current.collapsed).toBe(false);
    await call(() => h.result.current.onScrollBeginDrag());
    await call(() => h.result.current.onScrollEndDrag(release(2)));
    await call(() => h.result.current.onScroll(scroll(700)));
    await call(() => h.result.current.onScroll(scroll(900)));
    expect(h.result.current.collapsed).toBe(true);
    await call(() => h.result.current.onMomentumScrollEnd());
    await call(() => h.result.current.onScroll(scroll(2000)));
    await call(() => h.result.current.expand());
    expect(h.result.current.collapsed).toBe(false);
  });

  it('expand() brings it back', async () => {
    const { h, call } = await setup();
    await call(() => h.result.current.onScrollBeginDrag());
    await call(() => h.result.current.onScroll(scroll(400)));
    await call(() => h.result.current.onScroll(scroll(500)));
    expect(h.result.current.collapsed).toBe(true);
    await call(() => h.result.current.expand());
    expect(h.result.current.collapsed).toBe(false);
  });

  describe('while the recitation plays', () => {
    it('folds away when playback starts and returns when it pauses or ends', async () => {
      const h = await renderHook(({ playing }: { playing: boolean }) => useCollapsingBar(playing), { initialProps: { playing: false } });
      expect(h.result.current.collapsed).toBe(false);
      await h.rerender({ playing: true });
      expect(h.result.current.collapsed).toBe(true);
      await h.rerender({ playing: false });
      expect(h.result.current.collapsed).toBe(false);
    });

    it('stays open once the reader expands it, until playback starts again', async () => {
      const h = await renderHook(({ playing }: { playing: boolean }) => useCollapsingBar(playing), { initialProps: { playing: true } });
      expect(h.result.current.collapsed).toBe(true);
      await act(async () => h.result.current.expand());
      expect(h.result.current.collapsed).toBe(false);
      await h.rerender({ playing: true });
      expect(h.result.current.collapsed).toBe(false);
      await h.rerender({ playing: false });
      await h.rerender({ playing: true });
      expect(h.result.current.collapsed).toBe(true);
    });
  });
});
