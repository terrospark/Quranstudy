import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useIsFocused } from 'expo-router';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { reciteSupport } from '../../recite/reciteSupport';
import type { RecitePassage } from '../../recite/useRecitePassage';
import { useReciteSession, type ReciteView, type ReciteWordState } from '../../recite/useReciteSession';
import { HifzTestSession, type HifzTestSessionProps } from '../HifzTestSession';
import { uthmanicHafsText as drawn } from '../../reader/uthmanicHafsText';

jest.mock('expo-router', () => ({ useIsFocused: jest.fn(() => true) }));
jest.mock('../../../audio/player', () => ({ usePlayer: { getState: jest.fn() } }));
jest.mock('../../../haptics', () => ({ haptics: { select: jest.fn(), tick: jest.fn(), complete: jest.fn() } }));
jest.mock('../../recite/reciteSupport', () => ({ reciteSupport: jest.fn() }));
jest.mock('../../recite/useReciteSession', () => ({ useReciteSession: jest.fn() }));

const texts = ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَـٰنِ', 'ٱلرَّحِيمِ'];
const word = (verse: string, i: number, text: string, audioUrl: string | null = null) => ({ text, key: `${verse}:${i}`, audioUrl });
const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 2,
  ayat: [
    { verseKey: '1:1', number: 1, words: [word('1:1', 1, texts[0], 'https://a/1.mp3'), word('1:1', 2, texts[1])] },
    { verseKey: '1:2', number: 2, words: [word('1:2', 1, texts[2]), word('1:2', 2, texts[3])] },
  ],
};

const playWord = jest.fn();
const supportMock = reciteSupport as jest.Mock;
const sessionMock = useReciteSession as jest.Mock;
const focused = useIsFocused as jest.Mock;

const open = async (over: Partial<HifzTestSessionProps> = {}) => {
  const onDone = jest.fn();
  await render(<HifzTestSession passage={passage} unit="word" reveal="tap" onDone={onDone} {...over} />);
  return onDone;
};
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const reveal = () => press(copy.hifzTestShowNext);

const reciteView = (states: ReciteWordState[], over: Partial<ReciteView> = {}): ReciteView => ({
  support: 'ready',
  listening: false,
  words: passage.ayat.flatMap((a) => a.words).map((w, i) => ({ key: w.key, text: w.text, ayah: Number(w.key.split(':')[1]), state: states[i] ?? 'hidden', slipped: false, paused: false, corrected: false })),
  said: states.filter((s) => s === 'said' || s === 'helped').length,
  total: 4,
  helped: states.filter((s) => s === 'helped').length,
  slips: 0,
  complete: false,
  stopNote: null,
  tries: 0,
  toggle: jest.fn(),
  peek: jest.fn(),
  restart: jest.fn(),
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  focused.mockReturnValue(true);
  (usePlayer.getState as jest.Mock).mockReturnValue({ playWord });
  supportMock.mockResolvedValue('ready');
});

describe('HifzTestSession tap mode', () => {
  it('tap mode reveals word by word and Done reports tallies', async () => {
    const onDone = await open();
    texts.forEach((t) => expect(screen.queryByText(drawn(t))).toBeNull());
    await reveal();
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(screen.queryByText(drawn(texts[1]))).toBeNull();
    expect(haptics.tick).toHaveBeenCalledTimes(1);
    await press(copy.hifzTestDontKnow);
    await reveal();
    expect(screen.queryByText(copy.done)).toBeNull();
    expect(haptics.complete).not.toHaveBeenCalled();
    await reveal();
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    expect(screen.getByText(copy.hifzTestMissedHint)).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestShowNext)).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    // The learner marks one more word missed, then finishes.
    await fireEvent.press(screen.getByText(drawn(texts[3])));
    await press(copy.done);
    await press(copy.done);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith([
      { verseKey: '1:1', words: 2, missed: 1, hinted: 0 },
      { verseKey: '1:2', words: 2, missed: 1, hinted: 0 },
    ]);
  });

  it('ayah unit reveals whole ayat', async () => {
    await open({ unit: 'ayah' });
    await reveal();
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(screen.getByText(drawn(texts[1]))).toBeTruthy();
    expect(screen.queryByText(drawn(texts[2]))).toBeNull();
    await reveal();
    expect(screen.getByText(drawn(texts[3]))).toBeTruthy();
    expect(screen.getByText(copy.done)).toBeTruthy();
  });

  it('first Help me shows the word faintly and the second plays its audio, counted as one hint', async () => {
    const onDone = await open();
    await press(copy.hifzTestHint);
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(playWord).not.toHaveBeenCalled();
    await press(copy.hifzTestHint);
    expect(playWord).toHaveBeenCalledTimes(1);
    expect(playWord).toHaveBeenCalledWith('https://a/1.mp3');
    for (let i = 0; i < 4; i++) await reveal();
    await press(copy.done);
    expect(onDone.mock.calls[0][0][0]).toMatchObject({ verseKey: '1:1', hinted: 1, missed: 0 });
  });

  it('a second Help me on a word with no audio plays nothing', async () => {
    await open();
    await reveal();
    await press(copy.hifzTestHint);
    await press(copy.hifzTestHint);
    expect(playWord).not.toHaveBeenCalled();
  });

  it('the recitation model is not loaded in tap mode', async () => {
    await open();
    await reveal();
    expect(supportMock).not.toHaveBeenCalled();
    expect(sessionMock).not.toHaveBeenCalled();
  });

  it('the recitation model is not loaded in timer mode', async () => {
    await open({ reveal: 'timer' });
    expect(supportMock).not.toHaveBeenCalled();
    expect(sessionMock).not.toHaveBeenCalled();
  });
});

describe('HifzTestSession timer mode', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));

  it('timer mode reveals on each tick and pauses', async () => {
    await open({ reveal: 'timer', timerMs: 1000 });
    expect(screen.queryByText(copy.hifzTestShowNext)).toBeNull();
    await wait(1000);
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    await press(copy.hifzTestPause);
    await wait(5000);
    expect(screen.queryByText(drawn(texts[1]))).toBeNull();
    await press(copy.hifzTestResume);
    await wait(1000);
    expect(screen.getByText(drawn(texts[1]))).toBeTruthy();
  });

  it('uses the middle step for the unit when no speed is given', async () => {
    await open({ reveal: 'timer' });
    await wait(2999);
    expect(screen.queryByText(drawn(texts[0]))).toBeNull();
    await wait(1);
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
  });

  it('stops while the screen is not in front', async () => {
    const onDone = await open({ reveal: 'timer', timerMs: 1000 });
    focused.mockReturnValue(false);
    await act(async () => screen.rerender(<HifzTestSession passage={passage} unit="word" reveal="timer" timerMs={1000} onDone={onDone} />));
    await wait(5000);
    expect(screen.queryByText(drawn(texts[0]))).toBeNull();
  });

  it('stops revealing at the end and reports once on Done', async () => {
    const onDone = await open({ reveal: 'timer', timerMs: 1000 });
    await wait(10000);
    texts.forEach((t) => expect(screen.getByText(drawn(t))).toBeTruthy());
    expect(haptics.complete).toHaveBeenCalledTimes(1);
    expect(screen.getByText(copy.hifzTestMissedHint)).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestPause)).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
    await press(copy.done);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone.mock.calls[0][0]).toEqual([
      { verseKey: '1:1', words: 2, missed: 0, hinted: 0 },
      { verseKey: '1:2', words: 2, missed: 0, hinted: 0 },
    ]);
  });

  it('pressing a hidden word in timer mode starts from it, leaves earlier words untested and restarts the clock', async () => {
    const onDone = await open({ reveal: 'timer', timerMs: 1000 });
    await wait(900);
    await fireEvent.press(screen.getByLabelText(copy.hifzTestHiddenWord(3)));
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(screen.getByText(drawn(texts[1]))).toBeTruthy();
    // The pending tick must not reveal the next word straight after a manual start.
    await wait(900);
    expect(screen.queryByText(drawn(texts[2]))).toBeNull();
    await wait(100);
    expect(screen.getByText(drawn(texts[2]))).toBeTruthy();
    await wait(1000);
    await press(copy.done);
    expect(onDone).toHaveBeenCalledWith([{ verseKey: '1:2', words: 2, missed: 0, hinted: 0 }]);
  });

  it('hidden words are not buttons in tap mode', async () => {
    jest.useRealTimers();
    await open();
    expect(screen.queryByRole('button', { name: copy.hifzTestHiddenWord(1) })).toBeNull();
  });
});

describe('HifzTestSession recite mode', () => {
  it('recite mode uses useReciteSession and reports helped words as hints', async () => {
    const view = reciteView(['said', 'said', 'helped', 'said'], { complete: true });
    sessionMock.mockReturnValue(view);
    const onDone = await open({ reveal: 'recite' });
    await screen.findByText(drawn(texts[0]));
    expect(sessionMock).toHaveBeenCalledWith(passage, true);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledWith([
      { verseKey: '1:1', words: 2, missed: 0, hinted: 0, shown: 0, slipped: 0 },
      { verseKey: '1:2', words: 2, missed: 0, hinted: 1, shown: 1, slipped: 0 },
    ]);
    expect(haptics.complete).toHaveBeenCalledTimes(1);
  });

  it('Help me is the session peek and the microphone is its toggle', async () => {
    const view = reciteView(['said', 'current']);
    sessionMock.mockReturnValue(view);
    const onDone = await open({ reveal: 'recite' });
    await screen.findByText(drawn(texts[0]));
    await press(copy.hifzTestHint);
    expect(view.peek).toHaveBeenCalledTimes(1);
    await press(copy.reciteStart);
    expect(view.toggle).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.hifzTestShowNext)).toBeNull();
  });

  it('reports a recitation once however often it re-renders', async () => {
    sessionMock.mockReturnValue(reciteView(['said', 'said', 'said', 'said'], { complete: true }));
    const onDone = await open({ reveal: 'recite' });
    await act(async () => screen.rerender(<HifzTestSession passage={passage} unit="word" reveal="recite" onDone={onDone} />));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('says it is getting ready to listen while the support check runs, then recites when it is ready', async () => {
    let settle: (v: string) => void = () => undefined;
    supportMock.mockReturnValue(new Promise((r) => (settle = r)));
    sessionMock.mockReturnValue(reciteView(['current']));
    await open({ reveal: 'recite' });
    // Words, not a bare spinner: the first load of the listener can take a while.
    expect(screen.getByText(copy.reciteGettingReady)).toBeTruthy();
    expect(screen.getByLabelText(copy.reciteGettingReady)).toBeTruthy();
    expect(screen.queryByText(copy.hifzTestShowNext)).toBeNull();
    expect(sessionMock).not.toHaveBeenCalled();
    await act(async () => settle('ready'));
    expect(screen.queryByText(copy.reciteGettingReady)).toBeNull();
    expect(sessionMock).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: copy.reciteStart })).toBeTruthy();
  });

  it('recite falls back to tap when recitation is not ready', async () => {
    let settle: (v: string) => void = () => undefined;
    supportMock.mockReturnValue(new Promise((r) => (settle = r)));
    const onDone = await open({ reveal: 'recite' });
    expect(screen.getByLabelText(copy.reciteGettingReady)).toBeTruthy();
    await act(async () => settle('unavailable'));
    expect(screen.queryByLabelText(copy.reciteGettingReady)).toBeNull();
    await reveal();
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(sessionMock).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) await reveal();
    await press(copy.done);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  describe('when recitation cannot run mid-test', () => {
    const tapInstead = () => press(copy.hifzTestTapInstead);

    it('offers a way to finish by tapping when the passage cannot be followed', async () => {
      sessionMock.mockReturnValue(reciteView(['said', 'said'], { support: 'unavailable' }));
      await open({ reveal: 'recite' });
      await screen.findByText(copy.reciteUnavailable);
      expect(screen.getByRole('button', { name: copy.hifzTestTapInstead })).toBeTruthy();
    });

    it('offers it beside Open Settings when the microphone is refused', async () => {
      sessionMock.mockReturnValue(reciteView(['said', 'said'], { support: 'denied' }));
      await open({ reveal: 'recite' });
      await screen.findByText(copy.reciteDenied);
      expect(screen.getByRole('button', { name: copy.reciteOpenSettings })).toBeTruthy();
      expect(screen.getByRole('button', { name: copy.hifzTestTapInstead })).toBeTruthy();
    });

    it('tests only the ayat not yet recited, and keeps what was recited with its grading', async () => {
      // Ayah 1 recited with one word shown with help; nothing of ayah 2 said yet.
      sessionMock.mockReturnValue(reciteView(['said', 'helped', 'hidden', 'hidden'], { support: 'denied' }));
      const onDone = await open({ reveal: 'recite' });
      await tapInstead();
      // The tap run shows the second ayah's words only.
      await reveal();
      expect(screen.getByText(drawn(texts[2]))).toBeTruthy();
      expect(screen.queryByText(drawn(texts[0]))).toBeNull();
      await reveal();
      await press(copy.done);
      expect(onDone).toHaveBeenCalledTimes(1);
      expect(onDone).toHaveBeenCalledWith([
        { verseKey: '1:1', words: 2, missed: 0, hinted: 1, shown: 1, slipped: 0 },
        { verseKey: '1:2', words: 2, missed: 0, hinted: 0 },
      ]);
    });

    it('grades a hint in the tap run as hinted, so the ayah is hard', async () => {
      sessionMock.mockReturnValue(reciteView(['said', 'said', 'hidden', 'hidden'], { support: 'unavailable' }));
      const onDone = await open({ reveal: 'recite' });
      await tapInstead();
      await press(copy.hifzTestHint);
      await reveal();
      await reveal();
      await press(copy.done);
      const tallies = onDone.mock.calls[0][0];
      expect(tallies[1]).toEqual({ verseKey: '1:2', words: 2, missed: 0, hinted: 1 });
    });

    it('tests the whole passage by tapping when nothing was recited yet', async () => {
      sessionMock.mockReturnValue(reciteView([], { support: 'unavailable' }));
      const onDone = await open({ reveal: 'recite' });
      await tapInstead();
      for (let i = 0; i < 4; i++) await reveal();
      await press(copy.done);
      expect(onDone.mock.calls[0][0].map((t: { verseKey: string }) => t.verseKey)).toEqual(['1:1', '1:2']);
    });

    it('says why listening stopped, in the recited test too', async () => {
      sessionMock.mockReturnValue(reciteView(['said', 'current'], { stopNote: 'interrupted' }));
      await open({ reveal: 'recite' });
      await screen.findByText(copy.reciteStopInterrupted);
    });

    it('does not offer it while recitation works', async () => {
      sessionMock.mockReturnValue(reciteView(['said', 'current']));
      await open({ reveal: 'recite' });
      await screen.findByText(drawn(texts[0]));
      expect(screen.queryByRole('button', { name: copy.hifzTestTapInstead })).toBeNull();
    });
  });

  it('does not change mode after the test has started', async () => {
    supportMock.mockResolvedValue('unavailable');
    await open({ reveal: 'recite' });
    await screen.findByRole('button', { name: copy.hifzTestShowNext });
    await reveal();
    supportMock.mockResolvedValue('ready');
    await act(async () => undefined);
    expect(screen.getByText(drawn(texts[0]))).toBeTruthy();
    expect(sessionMock).not.toHaveBeenCalled();
  });
});
