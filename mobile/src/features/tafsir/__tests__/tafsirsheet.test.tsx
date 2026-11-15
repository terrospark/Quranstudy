import { fireEvent, render, screen } from '@testing-library/react-native';
import { useChapters } from '../../../api/queries';
import { useTafsir } from '../../../api/tafsir';
import { nextAyah, prevAyah } from '../step';
import { TafsirSheet } from '../TafsirSheet';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn() }));
jest.mock('../../../api/tafsir', () => ({
  ...jest.requireActual('../../../api/tafsir'),
  useTafsir: jest.fn(),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const counts: Record<number, number> = { 1: 7, 2: 286, 3: 200 };
const versesIn = (c: number) => counts[c];

const tafsirFor = (level: string, key: string) => {
  const covers = level === 'simple' && ['2:2', '2:3', '2:4', '2:5'].includes(key) ? ['2:2', '2:3', '2:4', '2:5'] : [key];
  const source = { simple: 'Tazkirul Quran', moderate: "Ma'arif al-Qur'an", detailed: 'Ibn Kathir (Abridged)' }[level];
  return { level, source, verseKey: key, covers, html: `<p>${level} on ${key}</p><p>الَّذِينَ يُؤْمِنُونَ</p>` };
};

const refetch = jest.fn();
let failing = false;

beforeEach(() => {
  failing = false;
  refetch.mockClear();
  (useChapters as jest.Mock).mockReturnValue({
    data: Object.entries(counts).map(([id, n]) => ({ id: Number(id), versesCount: n })),
  });
  (useTafsir as jest.Mock).mockImplementation((level: string, key: string) =>
    failing
      ? { data: undefined, isLoading: false, error: new Error('Quran content is temporarily unavailable'), refetch }
      : { data: tafsirFor(level, key), isLoading: false, error: null, refetch },
  );
});

describe('step', () => {
  it('steps past the covered range and across surahs', () => {
    expect(nextAyah(['2:2', '2:3', '2:4', '2:5'], versesIn)).toBe('2:6');
    expect(prevAyah(['2:2', '2:3', '2:4', '2:5'], versesIn)).toBe('2:1');
    expect(nextAyah(['2:286'], versesIn)).toBe('3:1');
    expect(prevAyah(['3:1'], versesIn)).toBe('2:286');
    expect(prevAyah(['1:1'], versesIn)).toBeNull();
    expect(nextAyah(['114:6'], () => 6)).toBeNull();
    expect(prevAyah(['3:1'], () => undefined)).toBeNull();
  });
});

describe('TafsirSheet', () => {
  it('shows the source, the covered range and the passage with Arabic', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('Tafsir')).toBeTruthy();
    expect(screen.getByText('Tazkirul Quran')).toBeTruthy();
    expect(screen.getByText('Ayahs 2:2–5')).toBeTruthy();
    expect(screen.getByText('simple on 2:3')).toBeTruthy();
    expect(screen.getByText('الَّذِينَ يُؤْمِنُونَ')).toBeTruthy();
  });

  it('changes depth with the segmented control', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Detailed' }));
    expect(useTafsir).toHaveBeenLastCalledWith('detailed', '2:3');
    expect(screen.getByText('Ibn Kathir (Abridged)')).toBeTruthy();
    expect(screen.getByText('Ayah 2:3')).toBeTruthy();
  });

  it('steps to the ayahs either side of the covered range', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Next ayah'));
    expect(screen.getByText('Ayah 2:6')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(screen.getByText('Ayahs 2:2–5')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(screen.getByText('Ayah 2:1')).toBeTruthy();
  });

  it('offers a calm retry when the content service is down', async () => {
    failing = true;
    await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    expect(screen.getByText('Quran content is temporarily unavailable')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });
});
