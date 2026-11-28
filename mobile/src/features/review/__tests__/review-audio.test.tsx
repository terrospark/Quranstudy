import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { api } from '../../../api/client';
import type { AudioEngine, EngineStatus } from '../../../audio/engine';
import { setEngine, usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { waitFor } from '../../../test-utils/waitFor';
import { ReviewSession } from '../ReviewSession';

// The real player with fake engines: a chapter recitation must not play through a review.
jest.mock('../../../api/client', () => ({ api: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../haptics', () => ({
  haptics: { reveal: jest.fn(), tick: jest.fn(), warn: jest.fn(), complete: jest.fn(), select: jest.fn() },
}));
jest.mock('../../../ui/a11y', () => ({
  useA11y: () => ({ reduceMotion: false, reduceTransparency: false }),
  useIsActive: () => true,
  useGlassOn: () => false,
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

class FakeEngine implements AudioEngine {
  loads: string[] = [];
  playCalls = 0;
  private cb: ((s: EngineStatus) => void) | null = null;
  async load(url: string): Promise<void> {
    this.loads.push(url);
  }
  play(): void {
    this.playCalls += 1;
  }
  pause(): void {}
  async seekTo(): Promise<void> {}
  setRate(): void {}
  onStatus(cb: (s: EngineStatus) => void): () => void {
    this.cb = cb;
    return () => {
      this.cb = null;
    };
  }
  release(): void {}
  showOnLockScreen(): void {}
  hideFromLockScreen(): void {}
  emit(s: Partial<EngineStatus>): void {
    this.cb?.({ positionMs: 0, playing: true, didJustFinish: false, error: null, ...s });
  }
}

function routes(path: string) {
  if (path.includes('/hifz/due')) return Promise.resolve({ due: [{ verse_key: '67:1', chapter: 67, juz: 29 }] });
  if (path.includes('/content/verses/')) {
    return Promise.resolve({
      verse: { verse_key: '67:1', verse_number: 1, text_uthmani: 'ARABIC-1', translations: [] },
    });
  }
  if (path.includes('/content/chapters?')) {
    return Promise.resolve({ chapters: [{ id: 67, name_simple: 'Al-Mulk', verses_count: 30 }] });
  }
  if (path.includes('/content/recitations/')) {
    return Promise.resolve({
      audio_files: [{ verse_key: '67:1', url: 'https://audio/67-1.mp3' }],
      pagination: { next_page: null },
    });
  }
  return Promise.reject(new Error(`unexpected ${path}`));
}

let chapter: FakeEngine;
let word: FakeEngine;
let qc: QueryClient;

beforeEach(() => {
  jest.spyOn(AppState, 'addEventListener').mockImplementation(() => ({ remove: jest.fn() }));
  chapter = new FakeEngine();
  word = new FakeEngine();
  setEngine(chapter, word);
  (api as jest.Mock).mockReset();
  (api as jest.Mock).mockImplementation(routes);
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
});
afterEach(() => qc.clear());

it('pauses a playing chapter when the review opens, and a clip does not bring it back', async () => {
  await usePlayer.getState().playChapter(36, [{ verseKey: '36:1', url: 'https://audio/36-1.mp3', segments: [] }]);
  expect(usePlayer.getState().playing).toBe(true);

  await render(
    <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
      <QueryClientProvider client={qc}>
        <ReviewSession learnerId="l1" onExit={jest.fn()} />
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  // Paused, not stopped: the pill can resume the surah after the review.
  expect(usePlayer.getState()).toMatchObject({ chapter: 36, playing: false });

  await waitFor(() => screen.getByText(copy.reciteFromMemory));
  await fireEvent.press(screen.getByRole('button', { name: copy.reveal }));
  await waitFor(() => expect(screen.getByRole('button', { name: /^Play / }).props.accessibilityState?.disabled).toBeFalsy());
  const chapterPlays = chapter.playCalls;
  await fireEvent.press(screen.getByRole('button', { name: /^Play / }));
  await waitFor(() => expect(word.playCalls).toBe(1));
  expect(word.loads).toEqual(['https://audio/67-1.mp3']);
  word.emit({ didJustFinish: true });
  expect(chapter.playCalls).toBe(chapterPlays);
  expect(usePlayer.getState()).toMatchObject({ chapter: 36, playing: false });
});
