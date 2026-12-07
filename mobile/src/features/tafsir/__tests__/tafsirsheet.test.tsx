import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useChapters } from '../../../api/queries';
import { useTafsir } from '../../../api/tafsir';
import * as Speech from 'expo-speech';
import { usePlayer } from '../../../audio/player';
import { nextAyah, prevAyah } from '../step';
import { copy } from '../../../copy';
import { TafsirSheet } from '../TafsirSheet';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
}));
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
    data: Object.entries(counts).map(([id, n]) => ({ id: Number(id), versesCount: n, nameSimple: `Surah ${id}`, nameArabic: 'سورة', translatedName: '' })),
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
  it('puts the controls beside the commentary on a wide page, and above it on a phone', async () => {
    const { StyleSheet } = require('react-native');
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    const dir = () => StyleSheet.flatten(screen.getByTestId('tafsir-layout').props.style).flexDirection;
    expect(dir()).toBeUndefined();
    await fireEvent(screen.getByTestId('tafsir-scroll'), 'layout', { nativeEvent: { layout: { width: 1024, height: 700 } } });
    expect(dir()).toBe('row');
    expect(StyleSheet.flatten(screen.getByTestId('tafsir-side').props.style).width).toBe(340);
    await fireEvent(screen.getByTestId('tafsir-scroll'), 'layout', { nativeEvent: { layout: { width: 390, height: 700 } } });
    expect(dir()).toBeUndefined();
  });

  it('the info button tells about the chosen book: what it is, its author and its language', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.queryByTestId('tafsir-book-about')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: copy.tafsirLevel }));
    expect(screen.getByText(copy.tafsirAboutBook('Tazkirul Quran'))).toBeTruthy();
    expect(screen.getByTestId('tafsir-book-about').props.children).toBe(copy.tafsirBookAbout.en_simple);
    expect(screen.getByText(copy.tafsirBookAuthor.en_simple)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tafsir-book-ar-detailed'));
    expect(screen.getByTestId('tafsir-book-about').props.children).toBe(copy.tafsirBookAbout.ar_detailed);
    expect(screen.getByText(copy.tafsirBookAuthor.ar_detailed)).toBeTruthy();
  });

  it('reads an Arabic tafsir when its book is chosen', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByTestId('tafsir-book-ar-moderate'));
    expect(useTafsir).toHaveBeenLastCalledWith('moderate', '2:3', true, 'ar');
  });

  it('jumps to another surah and ayah from the picker', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('Surah 2 · 2:2–5', { includeHiddenElements: true })).toBeTruthy();
    await fireEvent.press(screen.getByTestId('tafsir-choose-ayah'));
    await fireEvent.changeText(screen.getByLabelText('Find a surah'), '3');
    expect(screen.queryByLabelText('1. Surah 1')).toBeNull();
    await fireEvent.press(screen.getByLabelText('3. Surah 3'));
    await fireEvent.press(screen.getByLabelText('Ayah 7'));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '3:7', true, expect.any(String));
    expect(screen.getByText('Ayah 3:7')).toBeTruthy();
  });

  it('shows the source, the covered range and the passage with Arabic', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('Tafsir')).toBeTruthy();
    // Named once on its book card and once over the passage.
    expect(screen.getAllByText('Tazkirul Quran')).toHaveLength(2);
    expect(screen.getByText('Ayat 2:2–5')).toBeTruthy();
    expect(screen.getByText('simple on 2:3')).toBeTruthy();
    expect(screen.getByText('الَّذِينَ يُؤْمِنُونَ')).toBeTruthy();
  });

  it('changes the tafsir book with its card', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByTestId('tafsir-book-en-detailed'));
    expect(useTafsir).toHaveBeenLastCalledWith('detailed', '2:3', true, 'en');
    expect(screen.getAllByText('Ibn Kathir (Abridged)')).toHaveLength(2);
    expect(screen.getByText('Ayah 2:3')).toBeTruthy();
  });

  it('stops listening when the tafsir depth changes', async () => {
    (Speech.stop as jest.Mock).mockClear();
    usePlayer.setState({ playing: false });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Listen'));
    await fireEvent.press(screen.getByTestId('tafsir-book-en-detailed'));
    expect(Speech.stop).toHaveBeenCalled();
  });

  it('stops speech if Quran recitation starts', async () => {
    (Speech.stop as jest.Mock).mockClear();
    usePlayer.setState({ playing: false });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Listen'));
    await act(async () => {
      usePlayer.setState({ playing: true });
    });
    expect(Speech.stop).toHaveBeenCalled();
    expect(screen.getByLabelText('Listen')).toBeTruthy();
    usePlayer.setState({ playing: false });
  });

  it('steps to the ayahs either side of the covered range', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Next ayah'));
    expect(screen.getByText('Ayah 2:6')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(screen.getByText('Ayat 2:2–5')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(screen.getByText('Ayah 2:1')).toBeTruthy();
  });

  it('offers a calm retry when the content service is down', async () => {
    failing = true;
    await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    expect(screen.getByText("Couldn't load the tafsir. Check your connection.")).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
  });

  it('speaks English paragraphs in sequence, pauses recitation and stops speech on unmount', async () => {
    (Speech.stop as jest.Mock).mockClear();
    (Speech.speak as jest.Mock).mockClear();
    (useTafsir as jest.Mock).mockReturnValue({
      data: { ...tafsirFor('simple', '2:3'), html: '<p>simple on 2:3</p><p>second English paragraph</p><p>عَرَبِيّ</p>' },
      isLoading: false,
      error: null,
      refetch,
    });
    const pauseRecitation = jest.fn(() => usePlayer.setState({ playing: false }));
    usePlayer.setState({ playing: true, pause: pauseRecitation });
    const { unmount } = await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(pauseRecitation).toHaveBeenCalled();
    expect(Speech.speak).toHaveBeenCalledWith('simple on 2:3', expect.objectContaining({ onDone: expect.any(Function) }));
    const firstSpeech = (Speech.speak as jest.Mock).mock.calls[0]!;
    firstSpeech[1].onDone();
    expect(Speech.speak).toHaveBeenLastCalledWith('second English paragraph', expect.objectContaining({ onDone: expect.any(Function) }));
    await fireEvent.press(screen.getByLabelText('Stop listening'));
    expect(Speech.stop).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Listen'));
    (Speech.stop as jest.Mock).mockClear();
    await unmount();
    expect(Speech.stop).toHaveBeenCalledTimes(1);
  });

  it('offers reading controls and a reading-time estimate', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('1 min read')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Reading controls'));
    expect(screen.getByLabelText('Increase text size')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Paper' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'English' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'العربية' })).toBeTruthy();
  });

  it('fetches the selected language and speaks with its language code', async () => {
    (Speech.speak as jest.Mock).mockClear();
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Reading controls'));
    await fireEvent.press(screen.getByRole('radio', { name: 'العربية' }));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '2:3', true, 'ar');
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(Speech.speak).toHaveBeenCalledWith('simple on 2:3', expect.objectContaining({ language: 'ar' }));
  });

  it('toggles full screen mode on and off without losing the current passage', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.queryByTestId('tafsir-fullscreen-modal')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Full screen'));
    expect(screen.getByTestId('tafsir-fullscreen-modal')).toBeTruthy();
    expect(screen.getByText('simple on 2:3')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Exit full screen'));
    expect(screen.queryByTestId('tafsir-fullscreen-modal')).toBeNull();
  });
});
