import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Share, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { useChapters, useVerses } from '../../../api/queries';
import { useTafsir } from '../../../api/tafsir';
import * as Speech from 'expo-speech';
import { usePlayer } from '../../../audio/player';
import { nextAyah, prevAyah } from '../step';
import { useTafsirReading } from '../../../state/tafsirReading';
import { tafsirParts, partHeading } from '../tafsirParts';
import { TAFSIR_PREFS_DEFAULTS, sizeStep, useTafsirPrefs } from '../tafsirPrefs';
import { tafsirBlocks } from '../tafsirBlocks';
import { TafsirSheet } from '../TafsirSheet';
import { resetAllHints, useHints } from '../../hints';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn() } }));
jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  pause: jest.fn(),
  resume: jest.fn(),
}));
jest.mock('../../../api/queries', () => ({ useChapters: jest.fn(), useVerses: jest.fn() }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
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
  const more = level === 'simple' ? '' : '<h3>Rulings</h3><p>The second part.</p><h3>Lessons</h3><p>The third part speaks of taqwa.</p>';
  return { level, source, verseKey: key, covers, html: empty ? '' : `<p>${level} on ${key}</p><p>الَّذِينَ يُؤْمِنُونَ</p>${more}` };
};

const refetch = jest.fn();
let failing = false;
let empty = false;

const verse = (n: number, meaning: string) => ({
  id: n,
  verseKey: `2:${n}`,
  verseNumber: n,
  textUthmani: 'ذَٰلِكَ ٱلْكِتَـٰبُ',
  pageNumber: 2,
  juzNumber: 1,
  words: [
    { position: 1, charType: 'word', textUthmani: 'ذَٰلِكَ', textImlaei: 'ذلك', textIndopak: 'ذلك' },
    { position: 2, charType: 'word', textUthmani: 'ٱلْكِتَـٰبُ', textImlaei: 'الكتاب', textIndopak: 'الكتاب' },
    { position: 3, charType: 'end', textUthmani: '٢', textImlaei: '٢', textIndopak: '٢' },
  ],
  translations: [{ resourceId: 20, text: meaning }],
});
const verses = [verse(1, 'Alif Lam Mim'), verse(2, 'This is the Book'), verse(3, 'Who believe in the unseen<sup foot_note=1>1</sup>'), verse(4, 'And who believe in what was sent'), verse(5, 'Those are upon guidance')];

const wide = () => fireEvent(screen.getByTestId('tafsir-layout'), 'layout', { nativeEvent: { layout: { width: 1024, height: 700 } } });
const flat = (id: string) => StyleSheet.flatten(screen.getByTestId(id, { includeHiddenElements: true }).props.style);

beforeEach(() => {
  failing = false;
  empty = false;
  (router.back as jest.Mock).mockClear();
  (Speech.speak as jest.Mock).mockClear();
  useTafsirReading.setState({ size: 1, style: 'classic', showArabic: true, language: 'en' });
  useTafsirPrefs.setState({ ...TAFSIR_PREFS_DEFAULTS });
  (useVerses as jest.Mock).mockImplementation((chapter: number) => ({ data: chapter === 2 ? verses : [], error: null, refetch: jest.fn() }));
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

describe('tafsirParts', () => {
  it('starts a part at each heading and after six blocks', () => {
    const blocks = tafsirBlocks(`${'<p>a</p>'.repeat(7)}<h3>Rulings</h3><p>b</p>`);
    const parts = tafsirParts(blocks);
    expect(parts.map((p) => p.length)).toEqual([6, 1, 2]);
    expect(partHeading(parts[0])).toBeNull();
    expect(partHeading(parts[2])).toBe('Rulings');
    expect(tafsirParts([])).toEqual([]);
  });

  it('maps the stored size onto the four steps', () => {
    expect([0.85, 1, 1.12, 1.6].map(sizeStep)).toEqual([0, 1, 2, 3]);
  });
});

describe('TafsirSheet', () => {
  it('shows the phone header with the pinned ayah, and hides the ayah from the pin button', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByTestId('tafsir-header')).toBeTruthy();
    expect(screen.queryByTestId('tafsir-side')).toBeNull();
    expect(screen.getByLabelText('Close tafsir')).toBeTruthy();
    expect(screen.getByLabelText('Surah 2 2:2–5, choose another ayah')).toBeTruthy();
    expect(screen.getByTestId('tafsir-pinned-ayah')).toBeTruthy();
    expect(screen.getByText('Who believe in the unseen')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Hide the ayah'));
    expect(screen.queryByTestId('tafsir-pinned-ayah')).toBeNull();
    expect(useTafsirPrefs.getState().pinned).toBe(false);
    await fireEvent.press(screen.getByLabelText('Show the ayah'));
    expect(screen.getByTestId('tafsir-pinned-ayah')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close tafsir'));
    expect(router.back).toHaveBeenCalled();
  });

  it('keeps two panels on an iPad held upright, with a narrower side pane', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent(screen.getByTestId('tafsir-layout'), 'layout', { nativeEvent: { layout: { width: 768, height: 1000 } } });
    expect(flat('tafsir-layout').flexDirection).toBe('row');
    expect(flat('tafsir-side').width).toBe(320);
    await fireEvent(screen.getByTestId('tafsir-layout'), 'layout', { nativeEvent: { layout: { width: 600, height: 900 } } });
    expect(screen.queryByTestId('tafsir-side')).toBeNull();
  });

  it('lays out two panels on a wide page: the ayah and the ayah list on the left, the reading on the right', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(flat('tafsir-layout').flexDirection).toBeUndefined();
    await wide();
    expect(flat('tafsir-layout').flexDirection).toBe('row');
    expect(screen.queryByTestId('tafsir-header')).toBeNull();
    expect(screen.getByTestId('tafsir-side')).toBeTruthy();
    expect(screen.getByTestId('tafsir-pinned-ayah')).toBeTruthy();
    expect(screen.queryByLabelText('Hide the ayah')).toBeNull();
    expect(screen.getByTestId('tafsir-ayah-list')).toBeTruthy();
    expect(screen.getByLabelText('Ayah 2:3. Who believe in the unseen').props.accessibilityState).toEqual(expect.objectContaining({ selected: true }));
    await fireEvent.changeText(screen.getByLabelText('Search ayahs on this page by number or words'), 'guidance');
    expect(screen.queryByLabelText('Ayah 2:2. This is the Book')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Ayah 2:5. Those are upon guidance'));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '2:5', true, 'en');
    await fireEvent.changeText(screen.getByLabelText('Search ayahs on this page by number or words'), 'zzz');
    expect(screen.getByText('No ayah on this page matches. Try a number from 1 to 5, or another word.')).toBeTruthy();
  });

  it('chooses the book by depth and by language', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByRole('radio', { name: 'Simple, Tazkirul Quran' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('Fuller')).toBeTruthy();
    expect(screen.getByText('In depth')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: "Fuller, Ma'arif al-Qur'an" }));
    expect(useTafsir).toHaveBeenLastCalledWith('moderate', '2:3', true, 'en');
    await fireEvent.press(screen.getByRole('radio', { name: 'Arabic tafsir' }));
    expect(useTafsir).toHaveBeenLastCalledWith('moderate', '2:3', true, 'ar');
    expect(useTafsirReading.getState().language).toBe('ar');
    expect(screen.getByRole('radio', { name: 'Fuller, تفسير السعدي' })).toBeTruthy();
  });

  it('tells about the book from its chip', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('1 min read')).toBeTruthy();
    expect(screen.getByText('Explains 2:2 to 2:5 together')).toBeTruthy();
    expect(screen.queryByTestId('tafsir-book-about')).toBeNull();
    await fireEvent.press(screen.getByLabelText('About Tazkirul Quran'));
    expect(screen.getByTestId('tafsir-book-about')).toBeTruthy();
    expect(screen.getByText('Simple: short and plain')).toBeTruthy();
    expect(screen.getByText('Explains 2:2 to 2:5 together, as the book does')).toBeTruthy();
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.queryByTestId('tafsir-book-about')).toBeNull();
  });

  it('jumps to another surah and ayah from the title', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByTestId('tafsir-choose-ayah'));
    await fireEvent.changeText(screen.getByLabelText('Find a surah'), '3');
    await fireEvent.press(screen.getByLabelText('3. Surah 3'));
    await fireEvent.press(screen.getByLabelText('Ayah 7'));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '3:7', true, expect.any(String));
  });

  it('steps to the ayahs either side of the covered range from the bottom bar', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByTestId('tafsir-bar')).toBeTruthy();
    expect(screen.getByText('2:1')).toBeTruthy();
    expect(screen.getByText('2:6')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Next ayah'));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '2:6', true, 'en');
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    await fireEvent.press(screen.getByLabelText('Previous ayah'));
    expect(useTafsir).toHaveBeenLastCalledWith('simple', '2:1', true, 'en');
  });

  it('replaces one part with the next, moves the progress bar, and offers to resume', async () => {
    const view = await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    expect(screen.getByText('Part 1 of 3')).toBeTruthy();
    expect(screen.getByText('moderate on 2:3')).toBeTruthy();
    expect(screen.queryByText('The second part.')).toBeNull();
    expect(screen.queryByText('Previous part')).toBeNull();
    expect(flat('tafsir-progress').width).toBe('33%');
    await fireEvent.press(screen.getByText('Next: Rulings'));
    expect(screen.getByText('Part 2 of 3')).toBeTruthy();
    expect(screen.getByText('The second part.')).toBeTruthy();
    expect(screen.queryByText('moderate on 2:3')).toBeNull();
    expect(flat('tafsir-progress').width).toBe('67%');
    await fireEvent.press(screen.getByText('Next: Lessons'));
    expect(flat('tafsir-progress').width).toBe('100%');
    expect(screen.getByText('Back to the page at 2:3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Previous part'));
    expect(screen.getByText('The second part.')).toBeTruthy();

    await view.unmount();
    await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    expect(screen.getByTestId('tafsir-resume')).toBeTruthy();
    expect(screen.getByText('You stopped at part 2 of 3: Rulings')).toBeTruthy();
    await fireEvent.press(screen.getByText('Continue'));
    expect(screen.getByText('The second part.')).toBeTruthy();
    expect(screen.queryByTestId('tafsir-resume')).toBeNull();
  });

  it('lets the resume card be dismissed, and the last part lead back to the page', async () => {
    useTafsirPrefs.getState().setPlace('en_moderate|2:3', 2);
    await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    await fireEvent.press(screen.getByLabelText('Dismiss'));
    expect(screen.queryByTestId('tafsir-resume')).toBeNull();
    expect(screen.getByText('Part 1 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Next: Rulings'));
    await fireEvent.press(screen.getByText('Next: Lessons'));
    await fireEvent.press(screen.getByText('Back to the page at 2:3'));
    expect(router.back).toHaveBeenCalled();
  });

  it('reads the part aloud in sequence, pauses recitation, and stops when the part or book changes', async () => {
    const pause = jest.fn(() => usePlayer.setState({ playing: false }));
    usePlayer.setState({ playing: true, pause });
    const view = await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    expect(screen.queryByLabelText('Stop listening')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(pause).toHaveBeenCalled();
    expect(Speech.speak).toHaveBeenCalledWith('moderate on 2:3', expect.any(Object));
    expect(Speech.speak).not.toHaveBeenCalledWith('The second part.', expect.any(Object));
    expect(screen.getByLabelText('Pause listening')).toBeTruthy();
    expect(screen.getByLabelText('Stop listening')).toBeTruthy();
    (Speech.stop as jest.Mock).mockClear();
    await fireEvent.press(screen.getByText('Next: Rulings'));
    expect(Speech.stop).toHaveBeenCalled();
    expect(screen.getByLabelText('Listen')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(Speech.speak).toHaveBeenLastCalledWith('The second part.', expect.any(Object));
    (Speech.stop as jest.Mock).mockClear();
    await fireEvent.press(screen.getByRole('radio', { name: 'Simple, Tazkirul Quran' }));
    expect(Speech.stop).toHaveBeenCalled();
    (Speech.stop as jest.Mock).mockClear();
    await view.unmount();
    expect(Speech.stop).toHaveBeenCalled();
  });

  it('stops speech if Quran recitation starts', async () => {
    usePlayer.setState({ playing: false });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Listen'));
    (Speech.stop as jest.Mock).mockClear();
    await act(async () => {
      usePlayer.setState({ playing: true });
    });
    expect(Speech.stop).toHaveBeenCalled();
    expect(screen.getByLabelText('Listen')).toBeTruthy();
    usePlayer.setState({ playing: false });
  });

  it('speaks Arabic tafsir in Arabic', async () => {
    useTafsirReading.setState({ language: 'ar' });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(Speech.speak).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ language: 'ar' }));
  });

  it('swaps the bottom bar for passage actions when a passage is chosen', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await fireEvent.press(screen.getByTestId('tafsir-block-wrap-0'));
    expect(screen.queryByTestId('tafsir-bar')).toBeNull();
    expect(screen.getByLabelText('Passage actions')).toBeTruthy();
    expect(screen.queryByLabelText('Save')).toBeNull();
    expect(screen.queryByLabelText('Note')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Share'));
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('simple on 2:3') });
    expect(share).toHaveBeenCalledWith({ message: expect.stringContaining('Tazkirul Quran, 2:2–5') });
    await fireEvent.press(screen.getByLabelText('Copy'));
    const clipboard = jest.requireMock('expo-clipboard') as { setStringAsync: jest.Mock };
    expect(clipboard.setStringAsync).toHaveBeenCalledWith(expect.stringContaining('simple on 2:3'));
    expect(screen.getByText('Copied with its source: Tazkirul Quran, 2:2–5')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Done'));
    expect(screen.getByTestId('tafsir-bar')).toBeTruthy();
    share.mockRestore();
  });

  it('opens a word meaning as a bottom card', async () => {
    await render(<TafsirSheet verseKey="2:3" level="moderate" />);
    await fireEvent.press(screen.getByText('Next: Rulings'));
    await fireEvent.press(screen.getByText('Next: Lessons'));
    await fireEvent.press(screen.getByLabelText('taqwa, word meaning'));
    expect(screen.getByTestId('tafsir-word-meaning')).toBeTruthy();
    expect(screen.getByText('A short, plain summary to help you read on. It is not a ruling.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Close word meaning'));
    expect(screen.queryByTestId('tafsir-word-meaning')).toBeNull();
  });

  it('sets text size, line spacing and typeface from the reading style sheet', async () => {
    resetAllHints();
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(useHints.getState().done).not.toContain('tafsir.size');
    await fireEvent.press(screen.getByLabelText('Reading style'));
    expect(useHints.getState().done).toContain('tafsir.size');
    expect(screen.getByTestId('tafsir-style-panel')).toBeTruthy();
    expect(screen.getByText('Standard')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Larger text'));
    expect(screen.getByText('Large')).toBeTruthy();
    expect(useTafsirReading.getState().size).toBeCloseTo(19 / 17);
    await fireEvent.press(screen.getByRole('radio', { name: 'Compact' }));
    expect(useTafsirPrefs.getState().spacing).toBe('compact');
    await fireEvent.press(screen.getByRole('radio', { name: 'Serif' }));
    expect(useTafsirPrefs.getState().typeface).toBe('serif');
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.queryByTestId('tafsir-style-panel')).toBeNull();
  });

  it('goes full screen and leaves it again', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.queryByTestId('tafsir-fullscreen-modal')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Full screen'));
    expect(screen.getByTestId('tafsir-fullscreen-modal')).toBeTruthy();
    expect(screen.queryByTestId('tafsir-header')).toBeNull();
    expect(screen.queryByTestId('tafsir-bar')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Leave full screen'));
    expect(screen.queryByTestId('tafsir-fullscreen-modal')).toBeNull();
    expect(screen.getByTestId('tafsir-header')).toBeTruthy();
  });

  it('keeps the bottom bar in full screen on a wide page', async () => {
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    await wide();
    await fireEvent.press(screen.getByLabelText('Full screen'));
    expect(screen.queryByTestId('tafsir-side')).toBeNull();
    expect(screen.getByTestId('tafsir-bar')).toBeTruthy();
    expect(screen.getByLabelText('Leave full screen')).toBeTruthy();
  });

  it('shows a calm retry when the tafsir did not load', async () => {
    failing = true;
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('This tafsir did not load')).toBeTruthy();
    expect(screen.getByText('The connection dropped while fetching Tazkirul Quran. Your place is kept.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(refetch).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Listen'));
    expect(screen.getByText('Nothing to read aloud yet')).toBeTruthy();
  });

  it('offers another level when the book has no entry', async () => {
    empty = true;
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByText('No tafsir here in this book')).toBeTruthy();
    expect(flat('tafsir-progress').width).toBe('0%');
    await fireEvent.press(screen.getByText('Try Fuller'));
    expect(useTafsir).toHaveBeenLastCalledWith('moderate', '2:3', true, 'en');
  });

  it('shows the loading bars while the tafsir is fetched', async () => {
    (useTafsir as jest.Mock).mockReturnValue({ data: undefined, isLoading: true, error: null, refetch });
    await render(<TafsirSheet verseKey="2:3" level="simple" />);
    expect(screen.getByLabelText('Loading tafsir')).toBeTruthy();
  });
});
