import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import type { RecitePassage } from '../../recite/useRecitePassage';
import { useReciteSession, type ReciteView } from '../../recite/useReciteSession';
import { buildQuiz, seededRandom, type FillBlankQuestion, type NextAyahQuestion } from '../hifzQuiz';
import { QuizSession } from '../QuizSession';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), complete: jest.fn() } }));
jest.mock('../../reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));
jest.mock('../../recite/reciteSupport', () => ({ reciteSupport: jest.fn(), RECITE_LOCALE: 'ar-SA' }));
jest.mock('../../recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));

const sessionMock = useReciteSession as jest.Mock;

// A surah of six ayat of two words each; every text is distinct. The passage is ayat 2-4.
const surahAyat = Array.from({ length: 6 }, (_, i) => ({ verseKey: `9:${i + 1}`, text: `آية${i + 1} نَصٌّ${i + 1}` }));
const wordsOf = (n: number) => [
  { text: `أ${n}`, key: `9:${n}:1`, audioUrl: null },
  { text: `ب${n}`, key: `9:${n}:2`, audioUrl: null },
  { text: `ج${n}`, key: `9:${n}:3`, audioUrl: null },
];
const passage: RecitePassage = {
  chapter: 9,
  surahName: 'At-Tawbah',
  from: 2,
  to: 4,
  ayat: [2, 3, 4].map((n) => ({ verseKey: `9:${n}`, number: n, words: wordsOf(n) })),
};

const SEED = 3;
const rand = () => seededRandom(SEED);
const expected = (kind: 'nextAyah' | 'fillBlank', p = passage, s = surahAyat) => buildQuiz(kind, p, s, Math.min(5, p.ayat.length), seededRandom(SEED));

const open = async (kind: 'nextAyah' | 'fillBlank', over: Partial<React.ComponentProps<typeof QuizSession>> = {}) => {
  const onDone = jest.fn();
  await render(<QuizSession passage={passage} kind={kind} surahAyat={surahAyat} rand={rand()} reciteReady={false} onDone={onDone} {...over} />);
  return onDone;
};
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const optionText = (q: NextAyahQuestion | FillBlankQuestion, i: number) => (q.kind === 'nextAyah' ? q.options[i].text : q.options[i]);
const tallyKey = (q: NextAyahQuestion | FillBlankQuestion) => (q.kind === 'nextAyah' ? q.options[q.answer].verseKey : q.verseKey);
const wrongIndex = (q: NextAyahQuestion | FillBlankQuestion) => (q.answer === 0 ? 1 : 0);

const reciteView = (over: Partial<ReciteView> = {}): ReciteView => ({
  support: 'ready',
  listening: false,
  words: [],
  said: 0,
  total: 3,
  helped: 0,
  complete: false,
  toggle: jest.fn(),
  peek: jest.fn(),
  restart: jest.fn(),
  download: jest.fn(),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  sessionMock.mockReturnValue(reciteView());
});

describe('QuizSession', () => {
  it('a right pick tallies the next ayah as known', async () => {
    const questions = expected('nextAyah');
    // Passage ayat 2-4: the prompts are 2 and 3, because the answer (next) ayah must be in the passage.
    expect(questions.map((q) => tallyKey(q as NextAyahQuestion))).toEqual(expect.arrayContaining(['9:3']));
    expect(questions).toHaveLength(2);
    const onDone = await open('nextAyah');
    for (const q of questions) {
      expect(screen.getByText((q as NextAyahQuestion).prompt.text)).toBeTruthy();
      await press(optionText(q as NextAyahQuestion, q.answer));
      await press(screen.queryByRole('button', { name: copy.done }) ? copy.done : copy.quizNext);
    }
    expect(onDone).toHaveBeenCalledTimes(1);
    const tallies = onDone.mock.calls[0][0];
    expect(tallies).toHaveLength(questions.length);
    for (const q of questions) {
      expect(tallies).toContainEqual({ verseKey: tallyKey(q), words: 1, missed: 0, hinted: 0 });
    }
    // Every tally stays inside the learner's passage, never the ayah before or after it.
    const inside = new Set(passage.ayat.map((a) => a.verseKey));
    tallies.forEach((t: { verseKey: string }) => expect(inside.has(t.verseKey)).toBe(true));
  });

  it('a wrong pick shows the right one and tallies a miss', async () => {
    const questions = expected('nextAyah');
    const first = questions[0] as NextAyahQuestion;
    const onDone = await open('nextAyah');
    await press(optionText(first, wrongIndex(first)));
    expect(screen.getByText(copy.quizNotQuite)).toBeTruthy();
    // The right option is marked, and the learner cannot change the answer.
    expect(screen.getByRole('button', { name: first.options[first.answer].text }).props.accessibilityHint).toBe(copy.quizCorrect);
    await press(optionText(first, first.answer));
    expect(screen.getByText(copy.quizNotQuite)).toBeTruthy();
    for (let i = 0; i < questions.length; i++) {
      if (i > 0) await press(optionText(questions[i], questions[i].answer));
      await press(i === questions.length - 1 ? copy.done : copy.quizNext);
    }
    expect(onDone.mock.calls[0][0]).toContainEqual({ verseKey: first.options[first.answer].verseKey, words: 1, missed: 1, hinted: 0 });
  });

  it('fill the blank hides exactly one word and offers the exact words as options', async () => {
    const questions = expected('fillBlank') as FillBlankQuestion[];
    const q = questions[0];
    await open('fillBlank');
    // Exactly one hidden-word box; the other words of the ayah are drawn, inside the prompt card.
    const card = within(screen.getByTestId(`hifz-test-ayah-${q.words[0].ayah}`));
    expect(card.getAllByLabelText(copy.hifzTestHiddenWord(q.blank + 1))).toHaveLength(1);
    expect(card.queryByText(q.words[q.blank].text)).toBeNull();
    q.words.forEach((w, i) => {
      if (i !== q.blank) expect(card.getByText(w.text)).toBeTruthy();
    });
    for (const option of q.options) expect(screen.getByRole('button', { name: option })).toBeTruthy();
    await press(q.options[q.answer]);
    expect(card.getByText(q.words[q.blank].text)).toBeTruthy();
    expect(card.queryByLabelText(copy.hifzTestHiddenWord(q.blank + 1))).toBeNull();
    // The shown word is plain text, not a do-nothing button for screen readers.
    expect(card.queryByRole('button', { name: q.words[q.blank].text })).toBeNull();
    expect(card.queryAllByRole('button')).toHaveLength(0);
  });

  it('recite answer is offered only when recitation is ready, on the next ayah, and mounts the session only then', async () => {
    await open('nextAyah');
    expect(screen.queryByRole('button', { name: copy.hifzTestRevealRecite })).toBeNull();
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('with recitation ready, Recite aloud mounts the session for the answer ayah and a finished recitation counts as right', async () => {
    const questions = expected('nextAyah') as NextAyahQuestion[];
    const onDone = await open('nextAyah', { reciteReady: true });
    expect(sessionMock).not.toHaveBeenCalled();
    const i = 0;
    const q = questions[i];
    const key = q.options[q.answer].verseKey;
    sessionMock.mockReturnValue(
      reciteView({
        complete: true,
        words: wordsOf(Number(key.split(':')[1])).map((w, n) => ({ key: w.key, text: w.text, ayah: Number(key.split(':')[1]), state: n === 1 ? ('helped' as const) : ('said' as const) })),
      }),
    );
    await press(copy.hifzTestRevealRecite);
    expect(sessionMock).toHaveBeenCalled();
    expect(sessionMock.mock.calls[0][0].ayat.map((a: { verseKey: string }) => a.verseKey)).toEqual([key]);
    expect(screen.getByText(copy.quizCorrect)).toBeTruthy();
    for (let k = i; k < questions.length; k++) {
      if (k > i) await press(optionText(questions[k], questions[k].answer));
      await press(k === questions.length - 1 ? copy.done : copy.quizNext);
    }
    expect(onDone.mock.calls[0][0]).toContainEqual({ verseKey: key, words: 3, missed: 0, hinted: 1 });
  });

  it('fill the blank never offers Recite aloud', async () => {
    await open('fillBlank', { reciteReady: true });
    expect(screen.queryByRole('button', { name: copy.hifzTestRevealRecite })).toBeNull();
  });

  it('onDone only after the last question', async () => {
    const questions = expected('fillBlank') as FillBlankQuestion[];
    const onDone = await open('fillBlank');
    for (let i = 0; i < questions.length; i++) {
      expect(onDone).not.toHaveBeenCalled();
      await press(questions[i].options[questions[i].answer]);
      expect(screen.queryByRole('button', { name: copy.quizNext }) !== null || i === questions.length - 1).toBe(true);
      await press(i === questions.length - 1 ? copy.done : copy.quizNext);
    }
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
  });

  it('Next is not offered before an answer is picked', async () => {
    await open('fillBlank');
    expect(screen.queryByRole('button', { name: copy.quizNext })).toBeNull();
  });

  it('progress reads Question n of total', async () => {
    const questions = expected('fillBlank') as FillBlankQuestion[];
    await open('fillBlank');
    expect(screen.getByText(copy.hifzQuizProgress(1, questions.length))).toBeTruthy();
    await press(questions[0].options[questions[0].answer]);
    await press(copy.quizNext);
    expect(screen.getByText(copy.hifzQuizProgress(2, questions.length))).toBeTruthy();
  });

  it('sends at most one tally per ayah', async () => {
    const questions = expected('nextAyah') as NextAyahQuestion[];
    const onDone = await open('nextAyah');
    for (let i = 0; i < questions.length; i++) {
      await press(optionText(questions[i], questions[i].answer));
      await press(i === questions.length - 1 ? copy.done : copy.quizNext);
    }
    const keys = onDone.mock.calls[0][0].map((t: { verseKey: string }) => t.verseKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('a one-ayah passage has no next-ayah question even mid-surah: short message, no tallies', async () => {
    const one: RecitePassage = { ...passage, from: 3, to: 3, ayat: [passage.ayat[1]] };
    const onDone = await open('nextAyah', { passage: one, onBack: jest.fn(), reciteReady: true });
    expect(screen.getByText(copy.hifzQuizTooShort)).toBeTruthy();
    expect(screen.queryByRole('button', { name: copy.hifzTestRevealRecite })).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a passage that cannot make a question shows a short message and a way back, never an empty quiz', async () => {
    const last: RecitePassage = { ...passage, from: 6, to: 6, ayat: [{ verseKey: '9:6', number: 6, words: wordsOf(6) }] };
    const onBack = jest.fn();
    const onDone = await open('nextAyah', { passage: last, onBack });
    expect(screen.getByText(copy.hifzQuizTooShort)).toBeTruthy();
    expect(screen.queryByText(copy.hifzQuizProgress(1, 0))).toBeNull();
    await press(copy.hifzQuizBack);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
  });
});
