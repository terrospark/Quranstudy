import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { useFatihahJourney, useTeacherFeed, type FatihahJourney, type JourneySurah } from '../../../api/teacher';
import { copy } from '../../../copy';
import { FATIHAH_ROUTE, FatihahCard } from '../FatihahCard';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../../../api/teacher', () => ({ useFatihahJourney: jest.fn(), useTeacherFeed: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));

const ayahs = (chapter: number, total: number, done: number): JourneySurah['ayahs'] =>
  Array.from({ length: total }, (_, i) => ({
    verseKey: `${chapter}:${i + 1}`,
    state: i < done ? 'done' : i === done ? 'current' : 'later',
    completedAt: i < done ? '2026-12-01T00:00:00Z' : null,
  }));
const surah = (chapter: number, total: number, done: number): JourneySurah => ({
  chapter,
  open: true,
  current: done === total ? null : `${chapter}:${done + 1}`,
  ayahs: ayahs(chapter, total, done),
});
const journey = (done: number, surahs?: JourneySurah[]): FatihahJourney => ({
  chapter: 1,
  ayahs: ayahs(1, 7, done),
  current: done === 7 ? null : `1:${done + 1}`,
  surahs,
});
const show = async (query: { data?: FatihahJourney; isError?: boolean }, learnerId: string | null = 'L1', slate: unknown = null) => {
  (useFatihahJourney as jest.Mock).mockReturnValue(query);
  (useTeacherFeed as jest.Mock).mockReturnValue({ data: { slate } });
  await render(<FatihahCard learnerId={learnerId} />);
};
const opens = async () => {
  await fireEvent.press(screen.getByTestId('fatihah-card'));
  expect(router.push).toHaveBeenCalledWith(FATIHAH_ROUTE);
};

beforeEach(() => jest.clearAllMocks());

describe('Al-Fātiḥah on the Learn tab', () => {
  it('says how many ayat are understood and opens the page', async () => {
    await show({ data: journey(3) });
    expect(screen.getByText(copy.learnFatihahTitle)).toBeTruthy();
    expect(screen.getByText(copy.fatihahKnots(3))).toBeTruthy();
    await opens();
  });

  it('opens for a guest, who has no journey to wait for', async () => {
    await show({}, null);
    expect(screen.getByText(copy.fatihahPageHint)).toBeTruthy();
    await opens();
  });

  it.each([['loading', {}], ['failed', { isError: true }]])('still opens while the journey is %s, and claims no count', async (_, query) => {
    await show(query);
    expect(screen.queryByText(copy.fatihahKnots(0))).toBeNull();
    await opens();
  });

  it('speaks of the prayer surahs once the whole page is lit', async () => {
    await show({ data: journey(7, [surah(112, 4, 0), surah(108, 3, 1)]) });
    expect(screen.getByText(copy.prayerTitle)).toBeTruthy();
    expect(screen.getByText(copy.prayerNextLesson('Al-Kawthar', 2))).toBeTruthy();
    await opens();
  });

  it('asks which surah they recite when none is begun', async () => {
    await show({ data: journey(7, [surah(112, 4, 0)]) });
    expect(screen.getByText(copy.prayerOpen)).toBeTruthy();
  });

  it('stays with Al-Fātiḥah when all seven are done but the server knows no prayer surahs', async () => {
    await show({ data: journey(7) });
    expect(screen.getByText(copy.learnFatihahTitle)).toBeTruthy();
    expect(screen.getByText(copy.fatihahKnots(7))).toBeTruthy();
  });

  it('says when a slate is waiting inside', async () => {
    await show({ data: journey(3) }, 'L1', { verseKey: '1:2' });
    expect(screen.getByText(copy.teacherSlateInvite)).toBeTruthy();
  });
});
