import { fireEvent, render, screen } from '@testing-library/react-native';
import { localDate } from '../../../api/dates';
import { useVerseByKey } from '../../../api/queries';
import { useFatihahJourney, type FatihahJourney, type JourneyAyah } from '../../../api/teacher';
import { copy } from '../../../copy';
import { HeardInSalah } from '../HeardInSalah';
import { ayahToListenFor, useHeardInSalah } from '../heardInSalah';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('../../../api/teacher', () => ({ useFatihahJourney: jest.fn() }));
jest.mock('../../../api/queries', () => ({ useVerseByKey: jest.fn() }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../teacher/MushafAyah', () => ({ MushafAyah: () => null }));

const done = (verseKey: string, at: Date): JourneyAyah => ({ verseKey, state: 'done', completedAt: at.toISOString() });
const later = (verseKey: string): JourneyAyah => ({ verseKey, state: 'later', completedAt: null });
const old = new Date(2026, 10, 1, 12);
const journey = (ayahs: JourneyAyah[], more: JourneyAyah[] = []): FatihahJourney => ({
  chapter: 1,
  ayahs,
  current: null,
  surahs: [{ chapter: 112, open: true, current: null, ayahs: more }],
});

describe('which ayah is asked about', () => {
  it('is one finished on an earlier day, never today', () => {
    expect(ayahToListenFor(undefined, '2026-12-22')).toBeNull();
    expect(ayahToListenFor(journey([later('1:1')]), '2026-12-22')).toBeNull();
    expect(ayahToListenFor(journey([done('1:1', new Date(2026, 11, 22, 9))]), '2026-12-22')).toBeNull();
    expect(ayahToListenFor(journey([done('1:1', new Date(2026, 11, 21, 22))]), '2026-12-22')).toBe('1:1');
  });

  it('takes turns day by day, across a new month and the prayer surahs too', () => {
    const j = journey([done('1:1', old), done('1:2', old)], [done('112:1', old), later('112:2')]);
    const days = ['2026-12-30', '2026-12-31', '2027-01-01'].map((d) => ayahToListenFor(j, d));
    expect([...days].sort()).toEqual(['112:1', '1:1', '1:2']);
    expect(ayahToListenFor(j, '2027-01-02')).toBe(days[0]);
  });

  it('holds still when a lesson is finished during the day', () => {
    const before = journey([done('1:1', old), done('1:2', old), later('1:3')]);
    const after = journey([done('1:1', old), done('1:2', old), done('1:3', new Date(2026, 11, 22, 9))]);
    expect(ayahToListenFor(after, '2026-12-22')).toBe(ayahToListenFor(before, '2026-12-22'));
  });

  it('works with an older server that sends no surahs', () => {
    expect(ayahToListenFor({ chapter: 1, ayahs: [done('1:1', old)], current: null }, '2026-12-22')).toBe('1:1');
  });
});

describe('the question', () => {
  const show = () => render(<HeardInSalah learnerId="L1" />);
  beforeEach(() => {
    useHeardInSalah.setState({ last: {} });
    (useFatihahJourney as jest.Mock).mockReturnValue({ data: journey([done('1:2', old)]) });
    (useVerseByKey as jest.Mock).mockReturnValue({ data: { verseKey: '1:2', translations: [{ text: 'the meaning' }] }, isError: false });
  });

  it('keeps the meaning back until it is answered, then does not ask again that day', async () => {
    await show();
    expect(screen.queryByTestId('heard-meaning')).toBeNull();
    expect(screen.getByText(copy.heardPrivate)).toBeTruthy();
    await fireEvent.press(screen.getByText(copy.heardYes));
    expect(screen.getByTestId('heard-meaning')).toHaveTextContent('the meaning');
    expect(screen.getByText(copy.heardYesAfter)).toBeTruthy();
    expect(screen.queryByText(copy.heardYes)).toBeNull();
  });

  it('takes "not yet" kindly, and keeps the latest answer only', async () => {
    useHeardInSalah.setState({ last: { L1: { day: '2026-01-01', heard: true }, L2: { day: '2026-01-01', heard: true } } });
    await show();
    await fireEvent.press(screen.getByText(copy.heardNotYet));
    expect(screen.getByText(copy.heardNotYetAfter)).toBeTruthy();
    expect(useHeardInSalah.getState().last).toEqual({
      L1: { day: localDate(), heard: false },
      L2: { day: '2026-01-01', heard: true },
    });
  });

  it('is not there before an ayah is known, nor when the ayah cannot be loaded', async () => {
    (useFatihahJourney as jest.Mock).mockReturnValue({ data: journey([later('1:1')]) });
    const first = await show();
    expect(screen.queryByTestId('heard-in-salah')).toBeNull();
    await first.unmount();
    (useFatihahJourney as jest.Mock).mockReturnValue({ data: journey([done('1:2', old)]) });
    (useVerseByKey as jest.Mock).mockReturnValue({ data: undefined, isError: true });
    await show();
    expect(screen.queryByTestId('heard-in-salah')).toBeNull();
  });
});
