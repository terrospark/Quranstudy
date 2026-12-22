import { fireEvent, render, screen } from '@testing-library/react-native';
import { useFatihahJourney, type FatihahJourney, type JourneySurah } from '../../../api/teacher';
import { copy } from '../../../copy';
import { PrayerSurahs } from '../PrayerSurahs';
import { ayahSetLine, isJourneyAyah, nextAyah, PRAYER_SURAHS, surahName, surahUnderWay } from '../prayerSurahs';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/teacher', () => ({ useFatihahJourney: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
// The card has the Mushaf words and the way into the lesson; here only which ayah it is given.
const mockCard = jest.fn();
jest.mock('../DipCard', () => ({
  DipCard: (props: unknown) => {
    mockCard(props);
    return null;
  },
}));

const surah = (chapter: number, total: number, done: number, open = true, at = '2026-12-01T00:00:00Z'): JourneySurah => ({
  chapter,
  open,
  current: !open || done === total ? null : `${chapter}:${done + 1}`,
  ayahs: Array.from({ length: total }, (_, i) => ({
    verseKey: `${chapter}:${i + 1}`,
    state: i < done ? 'done' : i === done && open ? 'current' : 'later',
    completedAt: i < done ? at : null,
  })),
});
const journey = (surahs?: JourneySurah[], current: string | null = null): FatihahJourney => ({ chapter: 1, ayahs: [], current, surahs });
const show = async (data: FatihahJourney | undefined) => {
  (useFatihahJourney as jest.Mock).mockReturnValue({ data });
  await render(<PrayerSurahs learnerId="L1" />);
};
const shownAyah = () => (mockCard.mock.lastCall?.[0] as { verseKey: string; state: string; total: number } | undefined) ?? null;

beforeEach(() => mockCard.mockClear());

describe('which ayah is next', () => {
  it('is Al-Fātiḥah first, then the surah the Learner is in the middle of', () => {
    expect(nextAyah(undefined)).toBeNull();
    expect(nextAyah(journey([surah(112, 4, 0, false)], '1:3'))).toBe('1:3');
    expect(nextAyah(journey([surah(112, 4, 0), surah(113, 5, 2)]))).toBe('113:3');
  });

  it('never begins a surah for the Learner, and leaves a finished one alone', () => {
    expect(nextAyah(journey([surah(112, 4, 0), surah(113, 5, 0)]))).toBeNull();
    expect(nextAyah(journey([surah(112, 4, 4)]))).toBeNull();
    expect(nextAyah(journey())).toBeNull();
  });

  it('is in the one they sat with last when several are begun', () => {
    const list = [surah(112, 4, 1, true, '2026-12-03T00:00:00Z'), surah(108, 3, 1, true, '2026-12-09T00:00:00Z')];
    expect(surahUnderWay(list)?.chapter).toBe(108);
    expect(list.map((s) => s.chapter)).toEqual([112, 108]);
  });
});

describe('the ayat that have a lesson', () => {
  it('are Al-Fātiḥah and the seven prayer surahs, and nothing past their last ayah', () => {
    expect(PRAYER_SURAHS.reduce((n, s) => n + s.ayahCount, 0)).toBe(30);
    for (const key of ['1:1', '1:7', '112:4', '113:5', '114:6', '108:3', '103:3', '110:3', '109:6']) expect(isJourneyAyah(key)).toBe(true);
    for (const key of ['1:8', '112:5', '2:255', '111:1', '112', '']) expect(isJourneyAyah(key)).toBe(false);
  });

  it('say what was learnt in the words of their own surah', () => {
    expect(ayahSetLine('1:3')).toBe(copy.fatihahAyahSet(3));
    expect(ayahSetLine('112:2')).toBe(copy.prayerAyahSet(2));
  });
});

describe('PrayerSurahs', () => {
  it('draws nothing while the server does not know the prayer surahs', async () => {
    await show(journey());
    expect(screen.queryByTestId('prayer-surahs')).toBeNull();
    await show(undefined);
    expect(screen.queryByTestId('prayer-surahs')).toBeNull();
  });

  it('says what is coming, with nothing to press, until Al-Fātiḥah is understood', async () => {
    await show(journey([surah(112, 4, 0, false)], '1:2'));
    expect(screen.getByTestId('prayer-line').props.children).toBe(copy.prayerClosed);
    expect(screen.queryByTestId('prayer-surah-112')).toBeNull();
    expect(shownAyah()).toBeNull();
  });

  it('lets the Learner choose their surah, and gives its next ayah', async () => {
    await show(journey([surah(112, 4, 0), surah(113, 5, 0)]));
    expect(shownAyah()).toBeNull();
    await fireEvent.press(screen.getByTestId('prayer-surah-113'));
    expect(shownAyah()).toMatchObject({ verseKey: '113:1', state: 'current', total: 5 });
    expect(screen.getByTestId('prayer-surah-113').props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('knot-113:5')).toBeTruthy();
    expect(screen.queryByTestId('knot-1:1')).toBeNull();
  });

  it('opens at the surah already begun, and says its name and how far it has come', async () => {
    await show(journey([surah(112, 4, 0), surah(108, 3, 1)]));
    expect(shownAyah()).toMatchObject({ verseKey: '108:2' });
    expect(screen.getByTestId('prayer-surah-108').props.accessibilityLabel).toBe(`${surahName(108)}, ${copy.prayerKnots(1, 3)}`);
  });

  it('a surah whose every ayah is understood says so and can be opened again', async () => {
    await show(journey([surah(103, 3, 3)]));
    expect(screen.getByTestId('prayer-surah-103').props.accessibilityLabel).toBe(`${surahName(103)}, ${copy.prayerWhole}`);
    await fireEvent.press(screen.getByTestId('prayer-surah-103'));
    expect(shownAyah()).toMatchObject({ verseKey: '103:1', state: 'done' });
  });
});
