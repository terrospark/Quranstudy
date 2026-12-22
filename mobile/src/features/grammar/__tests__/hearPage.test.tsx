import { fireEvent, render, screen } from '@testing-library/react-native';
import { chapterFor } from '../chapters';
import { HearPage } from '../HearPage';
import { lessonPages, withAgain } from '../pages';
import { ROUTE } from '../route';
import { hearRounds, SOUND_PAIRS } from '../soundPairs';

const mockQuery = jest.fn();
const mockPlay = jest.fn();
jest.mock('../../../haptics', () => ({ haptics: { success: jest.fn(), select: jest.fn() } }));
jest.mock('../../../api/queries', () => ({ ...jest.requireActual('../../../api/queries'), useVerseByKey: (key: string) => mockQuery(key) }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: () => ({ playWord: mockPlay }) } }));
jest.mock('../../teacher/MushafAyah', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MushafAyah: ({ verse, onWordPress, speakGloss }: any) =>
      verse.words.map((w: any) => (
        <Pressable key={w.location} testID={`w-${w.location}`} accessibilityHint={speakGloss === false ? undefined : w.translation.text} onPress={() => onWordPress(w)}>
          <Text>{w.location}</Text>
        </Pressable>
      )),
  };
});

const refetch = jest.fn();
const url = (l: string) => `https://audio/${l}.mp3`;
const verseFor = (key: string) => ({
  verseKey: key,
  words: Array.from({ length: 20 }, (_, i) => `${key}:${i + 1}`).map((location, i) => ({
    position: i + 1,
    charType: 'word',
    location,
    translation: { text: `gloss ${location}` },
    audioUrl: url(location),
  })),
  translations: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  mockQuery.mockImplementation((key: string) => ({ data: verseFor(key), isError: false, refetch }));
});

describe('pairs of sounds', () => {
  it('stand only where both letters have been taught, and name two different places', () => {
    const ground = ROUTE.map((w) => w.id).filter((id) => id.startsWith('g-'));
    for (const [id, pairs] of Object.entries(SOUND_PAIRS)) {
      const met = ground
        .slice(0, ground.indexOf(id) + 1)
        .flatMap((g) => chapterFor(g)?.words ?? [])
        .map((w) => w.ar)
        .join(' ');
      for (const p of pairs) {
        for (const l of p.letters) expect({ id, l, met: met.includes(l) }).toEqual({ id, l, met: true });
        expect(p.letters[0]).not.toBe(p.letters[1]);
        expect(p.words[0]).not.toBe(p.words[1]);
        for (const w of p.words) expect(w).toMatch(/^([1-9]|[1-9]\d|10\d|11[0-4]):[1-9]\d{0,2}:[1-9]\d?$/);
      }
    }
  });

  it('do not always play the same word, or put it in the same place, and all come round', () => {
    const visits = Array.from({ length: 40 }, (_, v) => hearRounds('g-03', v));
    for (const p of SOUND_PAIRS['g-03']) {
      const played = visits.flat().filter((r) => r.options.includes(p.words[0]) && r.options.includes(p.words[1]));
      expect(new Set(played.map((r) => r.options[r.answer]))).toEqual(new Set(p.words));
      expect(new Set(played.map((r) => r.answer))).toEqual(new Set([0, 1]));
    }
    expect(visits.every((v) => v.length === 4)).toBe(true);
    expect(hearRounds('g-03', 5)).toEqual(hearRounds('g-03', 5));
    expect(hearRounds('b1-01')).toEqual([]);
  });

  it('come before the end of the rung, and missed questions still come after them', () => {
    const pages = lessonPages('g-02');
    const missed = pages.flatMap((p) => (p.kind === 'drill' ? [p.drill.id] : [])).slice(0, 1);
    const kinds = withAgain(pages, missed).map((p) => p.kind);
    expect(kinds.indexOf('hear')).toBeGreaterThan(kinds.lastIndexOf('teach'));
    expect(kinds.slice(-2)).toEqual(['drill', 'finish']);
    expect(lessonPages('g-01').map((p) => p.kind)).not.toContain('hear');
  });
});

describe('HearPage', () => {
  const [round, second] = hearRounds('g-02');
  const heard = round.options[round.answer];
  const wrong = 1 - round.answer;

  it('says the word, lets the other one be heard on a wrong pick, then shows both meanings', async () => {
    const onNext = jest.fn();
    await render(<HearPage rounds={[round, second]} onNext={onNext} />);
    expect(mockPlay.mock.calls).toEqual([[url(heard)]]);
    expect(screen.queryByTestId('hear-meaning-0')).toBeNull();
    // A screen reader must not give the answer away either.
    for (const l of round.options) expect(screen.getByTestId(`w-${l}`).props.accessibilityHint).toBeUndefined();
    await fireEvent.press(screen.getByTestId(`w-${round.options[wrong]}`));
    expect(mockPlay).toHaveBeenLastCalledWith(url(round.options[wrong]));
    expect(screen.queryByTestId('hear-next')).toBeNull();
    await fireEvent.press(screen.getByTestId('hear-play'));
    expect(mockPlay).toHaveBeenLastCalledWith(url(heard));
    await fireEvent.press(screen.getByTestId(`hear-option-${round.answer}`));
    for (const i of [0, 1]) expect(screen.getByTestId(`hear-meaning-${i}`)).toHaveTextContent(`gloss ${round.options[i]}`);
    await fireEvent.press(screen.getByTestId('hear-next'));
    expect(onNext).not.toHaveBeenCalled();
    expect(mockPlay).toHaveBeenLastCalledWith(url(second.options[second.answer]));
    await fireEvent.press(screen.getByTestId(`hear-option-${second.answer}`));
    await fireEvent.press(screen.getByTestId('hear-next'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('stays silent until both words are there, and offers another try when one fails', async () => {
    const [key] = round.options[0].split(/:\d+$/);
    mockQuery.mockImplementation((k: string) => (k === key ? { data: undefined, isError: false, refetch } : { data: verseFor(k), isError: false, refetch }));
    const view = await render(<HearPage rounds={[round]} onNext={jest.fn()} />);
    expect(screen.getByTestId('hear-loading')).toBeTruthy();
    expect(mockPlay).not.toHaveBeenCalled();
    mockQuery.mockImplementation((k: string) => (k === key ? { data: undefined, isError: true, refetch } : { data: verseFor(k), isError: false, refetch }));
    await view.rerender(<HearPage rounds={[round]} onNext={jest.fn()} />);
    await fireEvent.press(screen.getByTestId('hear-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('hear-option-0')).toBeNull();
  });
});
