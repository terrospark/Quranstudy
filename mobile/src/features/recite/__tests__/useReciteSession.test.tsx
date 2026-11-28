import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useSetAyahStatus } from '../../../api/hifz';
import { loadSpeechRecognitionRuntime } from '../../reader/speechRecognitionRuntime';
import type { RecitePassage } from '../useRecitePassage';
import { useReciteSession } from '../useReciteSession';

jest.mock('../../reader/speechRecognitionRuntime', () => ({ loadSpeechRecognitionRuntime: jest.fn() }));
jest.mock('../../../api/hifz', () => ({ useSetAyahStatus: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  mergeItem: jest.fn(),
  multiSet: jest.fn(),
}));

const START_OPTIONS = {
  lang: 'ar-SA',
  interimResults: true,
  continuous: true,
  requiresOnDeviceRecognition: true,
  addsPunctuation: false,
  recordingOptions: { persist: false },
};

// Al-Fatihah 1:1 and 1:3, where "the Entirely Merciful, the Especially Merciful" repeats.
const W = {
  bismi: 'بِسْمِ',
  allah: 'ٱللَّهِ',
  rahman: 'ٱلرَّحْمَـٰنِ',
  rahim: 'ٱلرَّحِيمِ',
  hamd: 'ٱلْحَمْدُ',
  lillah: 'لِلَّهِ',
};
const passage: RecitePassage = {
  chapter: 1,
  surahName: 'Al-Fatihah',
  from: 1,
  to: 3,
  ayat: [
    { verseKey: '1:1', number: 1, words: [W.bismi, W.allah, W.rahman, W.rahim].map((text, i) => ({ text, key: `1:1:${i + 1}` })) },
    { verseKey: '1:2', number: 2, words: [W.hamd, W.lillah].map((text, i) => ({ text, key: `1:2:${i + 1}` })) },
    { verseKey: '1:3', number: 3, words: [W.rahman, W.rahim].map((text, i) => ({ text, key: `1:3:${i + 1}` })) },
  ],
};

type Listener = (event: never) => void;
let listeners: Record<string, Listener[]>;
let mod: Record<string, jest.Mock>;
let appStateListener: ((s: string) => void) | undefined;
const fetchSpy = jest.fn();
let logs: jest.SpyInstance[];

function emit(name: string, event: object = {}) {
  return act(async () => {
    for (const l of listeners[name] ?? []) l(event as never);
  });
}
const hear = (transcript: string, isFinal = false) => emit('result', { isFinal, results: [{ transcript }] });

async function open(p: RecitePassage | null = passage) {
  const hook = await renderHook(({ p: current }: { p: RecitePassage | null }) => useReciteSession(current), {
    initialProps: { p },
  });
  await act(async () => {});
  return hook;
}
const states = (r: { current: ReturnType<typeof useReciteSession> }) => r.current.words.map((w) => w.state);

beforeEach(() => {
  jest.clearAllMocks();
  listeners = {};
  mod = {
    isRecognitionAvailable: jest.fn(() => true),
    supportsOnDeviceRecognition: jest.fn(() => true),
    getSupportedLocales: jest.fn(async () => ({ locales: ['ar-SA'], installedLocales: ['ar-SA'] })),
    requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
    getPermissionsAsync: jest.fn(async () => ({ granted: true })),
    androidTriggerOfflineModelDownload: jest.fn(async () => ({ status: 'download_success', message: '' })),
    start: jest.fn(),
    stop: jest.fn(),
    abort: jest.fn(),
    addListener: jest.fn((name: string, l: Listener) => {
      (listeners[name] ??= []).push(l);
      return { remove: () => { listeners[name] = listeners[name].filter((x) => x !== l); } };
    }),
  };
  (loadSpeechRecognitionRuntime as jest.Mock).mockReturnValue({ ExpoSpeechRecognitionModule: mod });
  appStateListener = undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, l: (s: string) => void) => {
    appStateListener = l;
    return { remove: jest.fn() };
  }) as never);
  global.fetch = fetchSpy as never;
  logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) => jest.spyOn(console, k).mockImplementation(() => {}));
});
afterEach(() => {
  jest.restoreAllMocks();
});

it('starts by checking the phone, then is ready with every word hidden but the first, which is current', async () => {
  const { result } = await open();
  expect(result.current.support).toBe('ready');
  expect(result.current).toMatchObject({ listening: false, said: 0, total: 8, helped: 0, complete: false });
  expect(states(result)).toEqual(['current', 'hidden', 'hidden', 'hidden', 'hidden', 'hidden', 'hidden', 'hidden']);
  expect(result.current.words[2]).toEqual({ key: '1:1:3', text: W.rahman, ayah: 1, state: 'hidden' });
  expect(result.current.words[4].ayah).toBe(2);
});

it('asks for permission, then starts with on-device recognition and nothing kept', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  expect(mod.requestPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(mod.start).toHaveBeenCalledTimes(1);
  expect(mod.start).toHaveBeenCalledWith(START_OPTIONS);
  expect(result.current.listening).toBe(true);
});

it('does not start when permission is refused, and says so', async () => {
  mod.requestPermissionsAsync.mockResolvedValue({ granted: false });
  const { result } = await open();
  await act(async () => result.current.toggle());
  expect(mod.start).not.toHaveBeenCalled();
  expect(result.current).toMatchObject({ support: 'denied', listening: false });
});

it('is ready again once the microphone is allowed in Settings', async () => {
  mod.requestPermissionsAsync.mockResolvedValue({ granted: false });
  const { result } = await open();
  await act(async () => result.current.toggle());
  await act(async () => appStateListener?.('active'));
  expect(result.current.support).toBe('ready');
});

it.each([
  ['the speech module is absent', () => (loadSpeechRecognitionRuntime as jest.Mock).mockReturnValue(null), 'unavailable'],
  ['the phone has no on-device recognition', () => mod.supportsOnDeviceRecognition.mockReturnValue(false), 'unavailable'],
  ['Arabic is not installed', () => mod.getSupportedLocales.mockResolvedValue({ locales: [], installedLocales: [] }), 'unavailable'],
])('never starts recognition when %s', async (_, arrange, support) => {
  arrange();
  const { result } = await open();
  expect(result.current.support).toBe(support);
  await act(async () => result.current.toggle());
  expect(mod.requestPermissionsAsync).not.toHaveBeenCalled();
  expect(mod.start).not.toHaveBeenCalled();
});

it('does nothing without a passage', async () => {
  const { result } = await open(null);
  expect(result.current).toMatchObject({ total: 0, words: [], complete: false });
  await act(async () => result.current.toggle());
  expect(mod.start).not.toHaveBeenCalled();
});

it('shows each word as it is heard and moves the current word on', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله');
  expect(states(result).slice(0, 4)).toEqual(['said', 'said', 'current', 'hidden']);
  expect(result.current.said).toBe(2);
  expect(result.current.words[0].text).toBe(W.bismi);
});

it('does not count a revised interim result twice', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم');
  await hear('بسم الله');
  await hear('بسم الله الرحمن');
  expect(result.current.said).toBe(3);
});

it('keeps a word shown when the recogniser changes its mind', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله');
  await hear('بسم');
  expect(result.current.said).toBe(2);
});

it('carries on from where a finished phrase left off, whether or not the phone repeats it', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله الرحمن الرحيم', true);
  expect(result.current.said).toBe(4);
  // Some phones send the whole session again; the earlier "الرحمن الرحيم" must not be heard as 1:3.
  await hear('بسم الله الرحمن الرحيم الحمد');
  expect(result.current.said).toBe(5);
  await hear('بسم الله الرحمن الرحيم الحمد لله', true);
  expect(result.current.said).toBe(6);
  // Others start each phrase afresh.
  await hear('الرحمن');
  expect(result.current.said).toBe(7);
});

it('ignores words that are not the ones expected', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('الحمد لله رب');
  expect(result.current.said).toBe(0);
});

it('shows one word with help, counts it, and carries on listening from there', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم');
  await act(async () => result.current.peek());
  expect(states(result).slice(0, 4)).toEqual(['said', 'helped', 'current', 'hidden']);
  expect(result.current).toMatchObject({ said: 2, helped: 1 });
  await hear('بسم الرحمن');
  expect(states(result).slice(0, 4)).toEqual(['said', 'helped', 'said', 'current']);
  expect(result.current).toMatchObject({ said: 3, helped: 1 });
});

it('shows a word with help before listening has begun', async () => {
  const { result } = await open();
  await act(async () => result.current.peek());
  expect(states(result).slice(0, 2)).toEqual(['helped', 'current']);
  expect(mod.start).not.toHaveBeenCalled();
});

it('stops listening and is complete once the last word is heard', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله الرحمن الرحيم الحمد لله الرحمن الرحيم');
  expect(result.current).toMatchObject({ said: 8, complete: true, listening: false });
  expect(states(result).every((s) => s === 'said')).toBe(true);
  expect(mod.stop).toHaveBeenCalledTimes(1);
  await act(async () => result.current.peek());
  expect(result.current.helped).toBe(0);
});

it('stops when the microphone button is pressed while listening', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await act(async () => result.current.toggle());
  expect(mod.stop).toHaveBeenCalledTimes(1);
  expect(mod.start).toHaveBeenCalledTimes(1);
  await emit('end');
  expect(result.current.listening).toBe(false);
});

it('stops listening on an error, and treats a refusal as denied', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await emit('error', { error: 'no-speech', message: '' });
  expect(result.current).toMatchObject({ listening: false, support: 'ready' });
  await act(async () => result.current.toggle());
  await emit('error', { error: 'not-allowed', message: '' });
  expect(result.current).toMatchObject({ listening: false, support: 'denied' });
});

it('turns itself off when the phone says Arabic is not supported after all', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await emit('error', { error: 'language-not-supported', message: '' });
  expect(result.current).toMatchObject({ listening: false, support: 'unavailable' });
});

it('is not listening when start throws', async () => {
  mod.start.mockImplementation(() => { throw new Error('busy'); });
  const { result } = await open();
  await act(async () => result.current.toggle());
  expect(result.current.listening).toBe(false);
});

it('starts again from nothing', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله');
  await act(async () => result.current.peek());
  await act(async () => result.current.restart());
  expect(mod.abort).toHaveBeenCalled();
  expect(result.current).toMatchObject({ said: 0, helped: 0, listening: false, complete: false });
  expect(states(result)[0]).toBe('current');
  // What was heard before the restart is forgotten.
  await act(async () => result.current.toggle());
  await hear('بسم');
  expect(result.current.said).toBe(1);
});

it('starts afresh when the passage changes', async () => {
  const { result, rerender } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله');
  const other: RecitePassage = { ...passage, chapter: 2, ayat: [{ verseKey: '2:1', number: 1, words: [{ text: 'الٓمٓ', key: '2:1:1' }] }] };
  await rerender({ p: other });
  expect(mod.abort).toHaveBeenCalled();
  expect(result.current).toMatchObject({ said: 0, total: 1, listening: false });
});

it('lets go of the microphone when the screen closes', async () => {
  const { result, unmount } = await open();
  await act(async () => result.current.toggle());
  await unmount();
  expect(mod.abort).toHaveBeenCalled();
  expect(Object.values(listeners).flat()).toHaveLength(0);
});

it('offers the system download where Arabic is missing on Android, then checks again', async () => {
  const { Platform } = jest.requireActual('react-native');
  const os = Platform.OS;
  Platform.OS = 'android';
  mod.getSupportedLocales.mockResolvedValueOnce({ locales: ['ar-SA'], installedLocales: [] });
  const { result } = await open();
  expect(result.current.support).toBe('needs-download');
  await act(async () => result.current.toggle());
  expect(mod.start).not.toHaveBeenCalled();
  await act(async () => result.current.download());
  expect(mod.androidTriggerOfflineModelDownload).toHaveBeenCalledWith({ locale: 'ar-SA' });
  expect(result.current.support).toBe('ready');
  Platform.OS = os;
});

it('keeps what is heard on the phone: nothing stored, sent or logged, and no status changed', async () => {
  const { result } = await open();
  await act(async () => result.current.toggle());
  await hear('بسم الله الرحمن', true);
  await act(async () => result.current.peek());
  await hear('الرحيم الحمد لله الرحمن الرحيم', true);
  expect(result.current.complete).toBe(true);
  for (const fn of Object.values(AsyncStorage)) expect(fn).not.toHaveBeenCalled();
  expect(fetchSpy).not.toHaveBeenCalled();
  for (const log of logs) expect(log).not.toHaveBeenCalled();
  expect(useSetAyahStatus).not.toHaveBeenCalled();
});
