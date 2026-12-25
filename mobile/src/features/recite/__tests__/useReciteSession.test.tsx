import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { AppState, Platform } from 'react-native';
import { useSetAyahStatus } from '../../../api/hifz';
import * as recite from '../../../native/jariyaRecite';
import { KNOT_MS } from '../engine/constants';
import type { HeardSymbol, SymbolEvent } from '../engine/types';
import type { RecitePassage } from '../useRecitePassage';
import { useReciteSession } from '../useReciteSession';

jest.mock('../../../native/jariyaRecite', () => ({
  hasReciteEngine: jest.fn(),
  prepareRecite: jest.fn(),
  micPermission: jest.fn(),
  requestMic: jest.fn(),
  startListening: jest.fn(),
  stopListening: jest.fn(),
  loadReference: jest.fn(),
  onSymbols: jest.fn(),
  onStopped: jest.fn(),
  playCorrection: jest.fn(),
}));
jest.mock('../../../api/hifz', () => ({ useSetAyahStatus: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  mergeItem: jest.fn(),
  multiSet: jest.fn(),
}));

const native = recite as unknown as Record<keyof typeof recite, jest.Mock>;

// Al-Fatihah 1:1-1:2: the API's words (shown once said) and the reference's sounds (what the model hears).
const TEXT = [
  ['بِسْمِ', 'ٱللَّهِ', 'ٱلرَّحْمَـٰنِ', 'ٱلرَّحِيمِ'],
  ['ٱلْحَمْدُ', 'لِلَّهِ', 'رَبِّ', 'ٱلْعَـٰلَمِينَ'],
];
const SOUNDS = [
  [
    ['بِسمِ', 'بِسم', null, null],
    ['للَااهِ', 'للَااااه', 'ءَللَااهِ', null],
    ['ررَحمَاانِ', 'ررَحمَاااان', 'ءَررَحمَاانِ', null],
    ['ررَحِۦۦۦۦم', null, 'ءَررَحِۦۦۦۦم', null],
  ],
  [
    ['ءَلحَمدُ', 'ءَلحَمدڇ', null, null],
    ['لِللَااهِ', 'لِللَااااه', null, null],
    ['رَببِ', 'رَببڇ', null, null],
    ['لعَاالَمِۦۦۦۦن', null, 'ءَلعَاالَمِۦۦۦۦن', null],
  ],
];
const mid = (ayah: number, word: number) => SOUNDS[ayah]![word]![0] as string;
const BASMALAH = [0, 1, 2, 3].map((i) => mid(0, i));
const HAMD = [0, 1, 2, 3].map((i) => mid(1, i));
const OPENERS = {
  v: 1,
  openers: {
    istiadha: ['ءَعُۥۥذُبِللََهِمِنَلشََيطَاانِلرََجِۦۦۦۦم'],
    basmalah: ['بِسمِللَااهِررَحمَاانِررَحِۦۦۦۦم'],
  },
};

const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 2,
  ayat: TEXT.map((words, a) => ({
    verseKey: `1:${a + 1}`,
    number: a + 1,
    words: words.map((text, i) => ({ text, key: `1:${a + 1}:${i + 1}`, audioUrl: null })),
  })),
};

/**
 * A pretend listener, as in the tracker's tests: symbols 60 ms apart, a result every 250 ms holding the
 * last 3 s. Its clock starts again at every session, as the native one does.
 */
class Mic {
  private t = 500;
  private nextEnd = 1000;
  private heard: HeardSymbol[] = [];

  say(...forms: string[]): this {
    for (const form of forms) {
      for (const s of form) {
        this.heard.push({ s, p: 1, tMs: this.t });
        this.t += 60;
      }
    }
    return this;
  }

  pause(ms = 1500): this {
    this.t += ms;
    return this;
  }

  events(): SymbolEvent[] {
    const out: SymbolEvent[] = [];
    while (this.nextEnd <= this.t) {
      const windowEndMs = this.nextEnd;
      const windowStartMs = Math.max(0, windowEndMs - 3000);
      out.push({
        windowStartMs,
        windowEndMs,
        emittedMs: windowEndMs + 120,
        symbols: this.heard.filter((h) => h.tMs >= windowStartMs && h.tMs <= windowEndMs),
      });
      this.nextEnd += 250;
    }
    return out;
  }
}

let symbolListeners: ((e: SymbolEvent) => void)[];
let stoppedListeners: ((e: { reason: string }) => void)[];
let appStateListener: ((s: string) => void) | undefined;
let logs: jest.SpyInstance[];
const fetchSpy = jest.fn();

/** Plays everything the mic has heard so far to the hook, as the native module would. */
const hear = (mic: Mic) =>
  act(async () => {
    for (const e of mic.events()) for (const l of [...symbolListeners]) l(e);
  });
const interrupt = (reason = 'interrupted') =>
  act(async () => {
    for (const l of [...stoppedListeners]) l({ reason });
  });

async function open(p: RecitePassage | null = passage, active = true) {
  const hook = await renderHook(
    ({ p: current, active: on }: { p: RecitePassage | null; active: boolean }) => useReciteSession(current, on),
    { initialProps: { p, active } },
  );
  await act(async () => {});
  return hook;
}
type Hook = { current: ReturnType<typeof useReciteSession> };
const states = (r: Hook) => r.current.words.map((w) => w.state);
const begin = (r: Hook) => act(async () => r.current.toggle());

const os = Platform.OS;
beforeEach(() => {
  jest.clearAllMocks();
  Platform.OS = 'ios';
  symbolListeners = [];
  stoppedListeners = [];
  native.hasReciteEngine.mockReturnValue(true);
  native.prepareRecite.mockResolvedValue(true);
  native.micPermission.mockResolvedValue('granted');
  native.requestMic.mockResolvedValue('granted');
  native.startListening.mockResolvedValue(undefined);
  native.loadReference.mockImplementation(async (chapter: number) =>
    JSON.stringify(chapter === 0 ? OPENERS : { v: 1, chapter, ayat: SOUNDS }),
  );
  native.onSymbols.mockImplementation((fn: (e: SymbolEvent) => void) => {
    symbolListeners.push(fn);
    return { remove: () => (symbolListeners = symbolListeners.filter((x) => x !== fn)) };
  });
  native.onStopped.mockImplementation((fn: (e: { reason: string }) => void) => {
    stoppedListeners.push(fn);
    return { remove: () => (stoppedListeners = stoppedListeners.filter((x) => x !== fn)) };
  });
  appStateListener = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, l) => {
    appStateListener = l as (s: string) => void;
    return { remove: () => (appStateListener = undefined) } as never;
  });
  global.fetch = fetchSpy as never;
  logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => jest.spyOn(console, k).mockImplementation(() => {}));
});
afterEach(() => {
  jest.restoreAllMocks();
  Platform.OS = os;
});

it('ready when the engine loads', async () => {
  const { result } = await open();
  expect(result.current.support).toBe('ready');
  expect(native.prepareRecite).toHaveBeenCalled();
  expect(result.current).toMatchObject({ listening: false, said: 0, total: 8, helped: 0, slips: 0, complete: false });
  expect(states(result)).toEqual(['current', ...Array(7).fill('hidden')]);
});

it('is checking until the engine has answered', async () => {
  native.prepareRecite.mockReturnValue(new Promise(() => {}));
  const { result } = await open();
  expect(result.current.support).toBe('checking');
});

it('unavailable in a build without the listener', async () => {
  native.hasReciteEngine.mockReturnValue(false);
  const { result } = await open();
  expect(result.current.support).toBe('unavailable');
  expect(native.prepareRecite).not.toHaveBeenCalled();
  await begin(result);
  expect(native.micPermission).not.toHaveBeenCalled();
  expect(native.startListening).not.toHaveBeenCalled();
});

it('unavailable when the model fails to load', async () => {
  native.prepareRecite.mockResolvedValue(false);
  const { result } = await open();
  expect(result.current.support).toBe('unavailable');
  await begin(result);
  expect(native.startListening).not.toHaveBeenCalled();
});

it('unavailable when the passage does not match the reference', async () => {
  // The API has a word the reference does not (as after a text update): follow nothing rather than the wrong words.
  const changed: RecitePassage = {
    ...passage,
    ayat: [passage.ayat[0]!, { ...passage.ayat[1]!, words: passage.ayat[1]!.words.slice(0, 3) }],
  };
  const { result } = await open(changed);
  expect(result.current.support).toBe('unavailable');
  await begin(result);
  expect(native.startListening).not.toHaveBeenCalled();
});

it('unavailable when a reference file cannot be read', async () => {
  native.loadReference.mockRejectedValue(new Error('missing'));
  const { result } = await open({ ...passage, chapter: 2, ayat: [{ ...passage.ayat[0]!, verseKey: '2:1' }] });
  expect(result.current.support).toBe('unavailable');
});

it('denied when the microphone is refused', async () => {
  native.micPermission.mockResolvedValue('undetermined');
  native.requestMic.mockResolvedValue('denied');
  const { result } = await open();
  await begin(result);
  expect(native.requestMic).toHaveBeenCalledTimes(1);
  expect(result.current).toMatchObject({ support: 'denied', listening: false });
  expect(native.startListening).not.toHaveBeenCalled();
});

it('does not ask again once the microphone was refused, and is ready when it is allowed in Settings', async () => {
  native.micPermission.mockResolvedValue('denied');
  const { result } = await open();
  await begin(result);
  expect(native.requestMic).not.toHaveBeenCalled();
  expect(result.current.support).toBe('denied');
  native.micPermission.mockResolvedValue('granted');
  await act(async () => appStateListener?.('active'));
  expect(result.current.support).toBe('ready');
});

it('symbols turn words said', async () => {
  const { result } = await open();
  await begin(result);
  expect(native.startListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(true);
  const mic = new Mic().say(BASMALAH[0]!, BASMALAH[1]!).pause();
  await hear(mic);
  expect(states(result).slice(0, 3)).toEqual(['said', 'said', 'current']);
  expect(result.current.words[0]).toMatchObject({ key: '1:1:1', text: TEXT[0]![0], ayah: 1, slipped: false });
  expect(result.current).toMatchObject({ said: 2, helped: 0, slips: 0 });
});

it('follows the basmalah as the first ayah when the passage starts at 1:1', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(...BASMALAH).pause());
  expect(result.current.said).toBe(4);
});

it('a confirmed mistake shows the current word as retry', async () => {
  const { result } = await open();
  await begin(result);
  const mic = new Mic().say(...BASMALAH).pause().say(HAMD[2]!, HAMD[3]!).pause();
  await hear(mic);
  expect(states(result).slice(3, 6)).toEqual(['said', 'retry', 'hidden']);
  expect(result.current.said).toBe(4);
});

it('after three wrong tries the reciter says the word once, and the learner says it next', async () => {
  const withAudio: RecitePassage = {
    ...passage,
    ayat: passage.ayat.map((a) => ({ ...a, words: a.words.map((w) => ({ ...w, audioUrl: `https://audio.test/${w.key}.mp3` })) })),
  };
  native.playCorrection.mockResolvedValue(true);
  const { result } = await open(withAudio);
  await begin(result);
  const mic = new Mic().say(...BASMALAH).pause();
  for (let i = 0; i < 2; i++) mic.say(HAMD[2]!, HAMD[3]!).pause();
  await hear(mic);
  expect(states(result)[4]).toBe('retry');
  expect(native.playCorrection).not.toHaveBeenCalled();
  await hear(mic.say(HAMD[2]!, HAMD[3]!).pause());
  expect(states(result)[4]).toBe('correcting');
  expect(native.playCorrection).toHaveBeenCalledTimes(1);
  expect(native.playCorrection).toHaveBeenCalledWith('https://audio.test/1:2:1.mp3');
  // More wrong tries while it is being corrected do not play it again.
  await hear(mic.say(HAMD[2]!, HAMD[3]!).pause());
  expect(native.playCorrection).toHaveBeenCalledTimes(1);
  // Said right after hearing it: the word counts as helped and the next one is current.
  await hear(mic.say(HAMD[0]!).pause());
  expect(states(result).slice(4, 6)).toEqual(['helped', 'current']);
  expect(result.current.helped).toBe(1);
  // The reciter said it: marked so the page can show it apart from a peek.
  expect(result.current.words.map((w) => w.corrected)).toEqual([false, false, false, false, true, false, false, false]);
});

it('notes a long pause before a word', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(...BASMALAH).pause(KNOT_MS + 500).say(HAMD[0]!).pause(800).say(HAMD[1]!).pause());
  expect(result.current.words.map((w) => w.paused).slice(0, 6)).toEqual([false, false, false, false, true, false]);
});

it('slips count words that went amber', async () => {
  const { result } = await open();
  await begin(result);
  const mic = new Mic().say(...BASMALAH).pause().say(HAMD[2]!, HAMD[3]!).pause();
  await hear(mic);
  await hear(mic.say(HAMD[0]!, HAMD[1]!).pause());
  expect(states(result).slice(4, 7)).toEqual(['said', 'said', 'current']);
  expect(result.current.words.map((w) => w.slipped)).toEqual([false, false, false, false, true, false, false, false]);
  expect(result.current.slips).toBe(1);
});

it('peek shows the word as helped', async () => {
  const { result } = await open();
  await begin(result);
  const mic = new Mic().say(BASMALAH[0]!).pause();
  await hear(mic);
  await act(async () => result.current.peek());
  expect(states(result).slice(0, 3)).toEqual(['said', 'helped', 'current']);
  expect(result.current).toMatchObject({ said: 2, helped: 1, listening: true });
  // Listening carries on from the word after the helped one.
  await hear(mic.say(BASMALAH[2]!).pause());
  expect(states(result).slice(0, 4)).toEqual(['said', 'helped', 'said', 'current']);
});

it('shows a word with help before listening has begun', async () => {
  const { result } = await open();
  await act(async () => result.current.peek());
  expect(states(result).slice(0, 2)).toEqual(['helped', 'current']);
  expect(native.startListening).not.toHaveBeenCalled();
});

it('an interruption stops listening and keeps said words', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(BASMALAH[0]!, BASMALAH[1]!).pause());
  await interrupt('interrupted');
  expect(result.current).toMatchObject({ listening: false, said: 2 });
  expect(states(result).slice(0, 3)).toEqual(['said', 'said', 'current']);
  // One tap carries on from the word reached, on a fresh native clock.
  await begin(result);
  expect(native.startListening).toHaveBeenCalledTimes(2);
  expect(result.current.listening).toBe(true);
  await hear(new Mic().say(BASMALAH[2]!, BASMALAH[3]!).pause());
  expect(result.current.said).toBe(4);
  expect(result.current.slips).toBe(0);
});

it('stops listening after an audio failure and starts again with one tap', async () => {
  const { result } = await open();
  await begin(result);
  await interrupt('audio');
  expect(result.current.listening).toBe(false);
  await begin(result);
  expect(result.current.listening).toBe(true);
});

it('ignores symbols that arrive after it stopped listening', async () => {
  const { result } = await open();
  await begin(result);
  await begin(result);
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(false);
  await hear(new Mic().say(BASMALAH[0]!).pause());
  expect(result.current.said).toBe(0);
});

it('stops listening when the screen goes inactive', async () => {
  const { result, rerender } = await open();
  await begin(result);
  await hear(new Mic().say(BASMALAH[0]!).pause());
  await rerender({ p: passage, active: false });
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current).toMatchObject({ listening: false, said: 1 });
  await begin(result);
  expect(native.startListening).toHaveBeenCalledTimes(1);
});

it.each(['background', 'inactive'])('stops listening when the app goes to %s', async (state) => {
  const { result } = await open();
  await begin(result);
  await act(async () => appStateListener?.(state));
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(false);
});

it('stops a start still on its way when the app goes to the background', async () => {
  let started: () => void = () => {};
  native.startListening.mockReturnValue(new Promise<void>((resolve) => (started = resolve)));
  const { result } = await open();
  await begin(result);
  await act(async () => appStateListener?.('background'));
  await act(async () => started());
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(false);
});

it('keeps asking for the microphone while the permission prompt makes the app inactive', async () => {
  let answer: (p: string) => void = () => {};
  native.micPermission.mockResolvedValue('undetermined');
  native.requestMic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result } = await open();
  await begin(result);
  await act(async () => appStateListener?.('inactive'));
  await act(async () => answer('granted'));
  expect(native.startListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(true);
});

it('does not start if the app went to the background while the phone was asking for permission', async () => {
  let answer: (p: string) => void = () => {};
  native.micPermission.mockResolvedValue('undetermined');
  native.requestMic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result } = await open();
  await begin(result);
  await act(async () => appStateListener?.('background'));
  await act(async () => answer('granted'));
  expect(native.startListening).not.toHaveBeenCalled();
  expect(result.current.listening).toBe(false);
});

it('does not start if the app is no longer in front once the permission is answered', async () => {
  let answer: (p: string) => void = () => {};
  native.micPermission.mockResolvedValue('undetermined');
  native.requestMic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result } = await open();
  await begin(result);
  const was = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  Object.defineProperty(AppState, 'currentState', { value: 'background', configurable: true, writable: true });
  try {
    await act(async () => answer('granted'));
  } finally {
    if (was) Object.defineProperty(AppState, 'currentState', was);
    else delete (AppState as { currentState?: unknown }).currentState;
  }
  expect(native.startListening).not.toHaveBeenCalled();
  expect(result.current.listening).toBe(false);
});

describe('on Android, whose permission prompt reads as the background', () => {
  const was = Object.getOwnPropertyDescriptor(AppState, 'currentState');
  const setCurrent = (value: string) =>
    Object.defineProperty(AppState, 'currentState', { value, configurable: true, writable: true });
  let answer: (p: string) => void;
  beforeEach(() => {
    Platform.OS = 'android';
    native.micPermission.mockResolvedValue('undetermined');
    native.requestMic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  });
  afterEach(() => {
    jest.useRealTimers();
    if (was) Object.defineProperty(AppState, 'currentState', was);
    else delete (AppState as { currentState?: unknown }).currentState;
  });
  const go = (state: string) =>
    act(async () => {
      setCurrent(state);
      appStateListener?.(state);
    });

  it('starts on the first tap, once the app is back in front', async () => {
    const { result } = await open();
    await begin(result);
    await go('background');
    await act(async () => answer('granted'));
    expect(native.startListening).not.toHaveBeenCalled();
    await go('active');
    expect(native.startListening).toHaveBeenCalledTimes(1);
    expect(result.current.listening).toBe(true);
  });

  it('says so when the microphone is refused', async () => {
    const { result } = await open();
    await begin(result);
    await go('background');
    await act(async () => answer('denied'));
    await go('active');
    expect(result.current.support).toBe('denied');
    expect(native.startListening).not.toHaveBeenCalled();
  });

  it('does not start if the app stays in the background', async () => {
    const { result } = await open();
    await begin(result);
    await go('background');
    jest.useFakeTimers();
    await act(async () => answer('granted'));
    await act(async () => jest.advanceTimersByTime(2000));
    await go('active');
    expect(native.startListening).not.toHaveBeenCalled();
    expect(result.current.listening).toBe(false);
  });

  it('still lets go of an open microphone in the background', async () => {
    native.micPermission.mockResolvedValue('granted');
    const { result } = await open();
    await begin(result);
    expect(result.current.listening).toBe(true);
    await go('background');
    expect(native.stopListening).toHaveBeenCalledTimes(1);
    expect(result.current.listening).toBe(false);
  });
});

it('stops a start that a late stop notice overtook', async () => {
  let started: () => void = () => {};
  native.startListening.mockReturnValue(new Promise<void>((resolve) => (started = resolve)));
  const { result } = await open();
  await begin(result);
  await interrupt();
  await act(async () => started());
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(false);
});

it('does not start if the screen was left while the phone was asking for permission', async () => {
  let answer: (p: string) => void = () => {};
  native.micPermission.mockResolvedValue('undetermined');
  native.requestMic.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  const { result, rerender } = await open();
  await begin(result);
  await rerender({ p: passage, active: false });
  await act(async () => answer('granted'));
  expect(native.startListening).not.toHaveBeenCalled();
  expect(result.current.listening).toBe(false);
});

it('does not start while the screen is not in front', async () => {
  const { result } = await open(passage, false);
  await begin(result);
  expect(native.micPermission).not.toHaveBeenCalled();
  expect(native.startListening).not.toHaveBeenCalled();
});

it('is not listening when the start fails', async () => {
  native.startListening.mockRejectedValue(new Error('busy'));
  const { result } = await open();
  await begin(result);
  expect(result.current).toMatchObject({ listening: false, support: 'ready' });
});

describe('stopNote', () => {
  it('is null until something stops', async () => {
    const { result } = await open();
    expect(result.current.stopNote).toBeNull();
    await begin(result);
    expect(result.current.stopNote).toBeNull();
  });

  it.each(['interrupted', 'audio', 'model'] as const)('names a %s stop, and clears when listening starts again', async (reason) => {
    const { result } = await open();
    await begin(result);
    await interrupt(reason);
    expect(result.current).toMatchObject({ listening: false, stopNote: reason });
    await begin(result);
    expect(result.current).toMatchObject({ listening: true, stopNote: null });
  });

  it('says the start failed, and clears on the next try', async () => {
    native.startListening.mockRejectedValueOnce(new Error('busy'));
    const { result } = await open();
    await begin(result);
    expect(result.current).toMatchObject({ listening: false, support: 'ready', stopNote: 'start-failed' });
    await begin(result);
    expect(result.current).toMatchObject({ listening: true, stopNote: null });
  });

  it('is not set by the learner stopping, or by the app going to the background', async () => {
    const { result } = await open();
    await begin(result);
    await begin(result);
    expect(result.current.stopNote).toBeNull();
    await begin(result);
    await act(async () => appStateListener?.('background'));
    expect(result.current).toMatchObject({ listening: false, stopNote: null });
  });

  it('is cleared when the app leaves, even if the phone reported the stop first', async () => {
    const { result } = await open();
    await begin(result);
    await interrupt('interrupted');
    expect(result.current.stopNote).toBe('interrupted');
    await act(async () => appStateListener?.('background'));
    expect(result.current.stopNote).toBeNull();
  });

  it('clears when the passage is started again', async () => {
    const { result } = await open();
    await begin(result);
    await interrupt('audio');
    expect(result.current.stopNote).toBe('audio');
    await act(async () => result.current.restart());
    expect(result.current.stopNote).toBeNull();
  });

  it('clears for a new passage', async () => {
    const { result, rerender } = await open();
    await begin(result);
    await interrupt('model');
    await rerender({ p: { ...passage, to: 1, ayat: [passage.ayat[0]!] }, active: true });
    await act(async () => {});
    expect(result.current.stopNote).toBeNull();
  });
});

it('starts once when the microphone button is pressed twice in a hurry', async () => {
  const { result } = await open();
  await act(async () => {
    result.current.toggle();
    result.current.toggle();
  });
  expect(native.startListening).toHaveBeenCalledTimes(1);
  expect(result.current.listening).toBe(true);
});

it('stops listening and is complete once the last word is heard', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(...BASMALAH).pause(500).say(...HAMD).pause());
  expect(result.current).toMatchObject({ said: 8, complete: true, listening: false });
  expect(states(result).every((s) => s === 'said')).toBe(true);
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  await act(async () => result.current.peek());
  expect(result.current.helped).toBe(0);
});

it('restart hides every word again', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(BASMALAH[0]!, BASMALAH[1]!).pause());
  await act(async () => result.current.peek());
  await act(async () => result.current.restart());
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current).toMatchObject({ said: 0, helped: 0, slips: 0, listening: false, complete: false });
  expect(states(result)).toEqual(['current', ...Array(7).fill('hidden')]);
  // What was heard before the restart is forgotten: a new tracker follows from the first word.
  await begin(result);
  await hear(new Mic().say(BASMALAH[0]!).pause());
  expect(result.current.said).toBe(1);
});

it('starts afresh when the passage changes', async () => {
  const { result, rerender } = await open();
  await begin(result);
  await hear(new Mic().say(BASMALAH[0]!, BASMALAH[1]!).pause());
  const second: RecitePassage = { ...passage, from: 2, ayat: [passage.ayat[1]!] };
  await rerender({ p: second, active: true });
  await act(async () => {});
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(result.current).toMatchObject({ support: 'ready', said: 0, total: 4, listening: false });
  expect(states(result)).toEqual(['current', 'hidden', 'hidden', 'hidden']);
});

it('loads each surah reference once', async () => {
  const surah = { ...passage, chapter: 3, ayat: [{ ...passage.ayat[0]!, verseKey: '3:1' }] };
  const first = await open(surah);
  await first.unmount();
  const second = await open(surah);
  expect(second.result.current.support).toBe('ready');
  expect(native.loadReference.mock.calls.filter(([c]) => c === 3)).toHaveLength(1);
  await second.unmount();
});

it('lets go of the microphone when the screen closes', async () => {
  const { result, unmount } = await open();
  await begin(result);
  await unmount();
  expect(native.stopListening).toHaveBeenCalledTimes(1);
  expect(symbolListeners).toHaveLength(0);
  expect(stoppedListeners).toHaveLength(0);
  expect(appStateListener).toBeUndefined();
});

it('never touches the microphone on closing if reciting never began', async () => {
  const { unmount } = await open();
  await unmount();
  expect(native.stopListening).not.toHaveBeenCalled();
});

it('keeps what is heard on the phone: nothing stored, sent, or logged but timing numbers', async () => {
  const { result } = await open();
  await begin(result);
  await hear(new Mic().say(...BASMALAH).pause(500).say(...HAMD).pause());
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(AsyncStorage.mergeItem).not.toHaveBeenCalled();
  expect(AsyncStorage.multiSet).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(useSetAyahStatus).not.toHaveBeenCalled();
  const logged = logs.flatMap((spy) => spy.mock.calls.flat().map(String)).join('\n');
  for (const s of [...TEXT.flat(), ...SOUNDS.flat().map((w) => w[0] as string)]) expect(logged).not.toContain(s);
  expect(logged).not.toMatch(/[؀-ۿ]/);
  // In development the time from a word's end to its highlight is logged, as a number only.
  expect(logged).toMatch(/word latency -?\d+ ms/);
});
