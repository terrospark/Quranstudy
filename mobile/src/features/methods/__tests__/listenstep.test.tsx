import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { usePlayer } from '../../../audio/player';
import { useRecitation, useVerses } from '../../../api/queries';
import type { MethodStep } from '../methods';
import { ListenStep } from '../ListenStep';

jest.mock('../../../api/client', () => ({ api: jest.fn(), ApiError: class extends Error {} }));
jest.mock('../../../api/supabase', () => ({}));
jest.mock('../../../api/queries', () => ({
  useReciters: () => ({ data: [] }),
  useRecitation: jest.fn(),
  useVerses: jest.fn(),
  useActiveLearnerId: () => 'l1',
}));
jest.mock('../../../audio/player', () => {
  const playChapter = jest.fn();
  const stop = jest.fn();
  const usePlayer = Object.assign(jest.fn(), { getState: () => ({ playChapter, stop }) });
  return { usePlayer };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const audio = [1, 2, 3, 4].map((n) => ({ verseKey: `2:${n}`, url: `u${n}`, segments: [] }));
const verses = [1, 2, 3, 4].map((n) => ({ verseKey: `2:${n}`, verseNumber: n, textUthmani: `TEXT-${n}`, translations: [] }));
const step: MethodStep = { kind: 'listen', verseKeys: ['2:2', '2:3'], repeats: 3, look: true, stage: 'pair:2-3' };
const { playChapter, stop } = usePlayer.getState() as unknown as { playChapter: jest.Mock; stop: jest.Mock };

beforeEach(() => {
  playChapter.mockClear();
  stop.mockClear();
  (useRecitation as jest.Mock).mockReturnValue({ data: audio });
  (useVerses as jest.Mock).mockReturnValue({ data: verses });
});

const renderStep = (onNext = jest.fn()) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ListenStep step={step} chapter={2} onNext={onNext} />
    </QueryClientProvider>,
  );

it('shows only the ayat of the step, whole', async () => {
  await renderStep();
  expect(screen.getByText('TEXT-2')).toBeTruthy();
  expect(screen.getByText('TEXT-3')).toBeTruthy();
  expect(screen.queryByText('TEXT-1')).toBeNull();
});

it("Play calls playChapter with the step's range", async () => {
  await renderStep();
  await fireEvent.press(screen.getByRole('button', { name: copy.play }));
  expect(playChapter).toHaveBeenCalledWith(2, audio, '2:2', {
    range: 'custom',
    bounds: { custom: { first: 1, last: 2 } },
    prefs: expect.objectContaining({ repeatAyah: 1, repeatRange: 3, autoAdvance: false }),
  });
});

it('Next is enabled before playing and stops the player', async () => {
  const onNext = jest.fn();
  await renderStep(onNext);
  await fireEvent.press(screen.getByRole('button', { name: copy.methodNext }));
  expect(stop).toHaveBeenCalled();
  expect(onNext).toHaveBeenCalledTimes(1);
});

it('leaving the step stops the player', async () => {
  const view = await renderStep();
  expect(stop).not.toHaveBeenCalled();
  await view.unmount();
  expect(stop).toHaveBeenCalled();
});

it("plays in the Memorize reciter, not the reader's, and offers to change it", async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useMemorizeReciter } = require('../../memorize/memorizeReciter');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useReaderSettings } = require('../../reader/readerSettings');
  useReaderSettings.getState().setReciter(81, 'chapter', 'mp3quran');
  useMemorizeReciter.getState().setReciter({ id: 13, kind: 'chapter', source: 'qf' });
  await renderStep();
  expect(useRecitation).toHaveBeenLastCalledWith(13, 2, 'chapter', 'qf');
  expect(screen.getByTestId('memorize-reciter')).toBeTruthy();
});
