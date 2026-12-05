import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { loadSpeechRecognitionRuntime } from '../reader/speechRecognitionRuntime';
import { advance, heardWords, matchKey } from './arabicMatch';
import { noteReciteError } from './reciteDiagnostics';
import { RECITE_LOCALE, reciteLocale, reciteSupport } from './reciteSupport';
import type { RecitePassage } from './useRecitePassage';

export type ReciteWordState = 'hidden' | 'current' | 'said' | 'helped';

export interface ReciteView {
  support: 'checking' | 'ready' | 'needs-download' | 'unavailable' | 'denied';
  listening: boolean;
  /** `text` is the API's own; it is shown only once the word is said or helped. */
  words: { key: string; text: string; ayah: number; state: ReciteWordState }[];
  /** Words showing, with or without help. */
  said: number;
  total: number;
  helped: number;
  complete: boolean;
  toggle: () => void;
  peek: () => void;
  restart: () => void;
  download: () => void;
}

const startsWith = (words: readonly string[], prefix: readonly string[]) =>
  prefix.length > 0 && prefix.length <= words.length && prefix.every((w, i) => words[i] === w);

/**
 * Follows a recitation with the phone's own speech recognition. What is heard lives only in
 * this hook's memory while it is compared: it is never stored, logged or sent, and reciting
 * changes no memorization status.
 *
 * `active` is whether the screen is in front; the microphone is let go the moment it is not.
 */
export function useReciteSession(passage: RecitePassage | null, active = true): ReciteView {
  const [support, setSupport] = useState<ReciteView['support']>('checking');
  const [listening, setListening] = useState(false);
  const [shown, setShown] = useState(0);
  const [helpedAt, setHelpedAt] = useState<ReadonlySet<number>>(() => new Set());

  const flat = useMemo(
    () => (passage?.ayat ?? []).flatMap((a) => a.words.map((w) => ({ key: w.key, text: w.text, ayah: a.number }))),
    [passage],
  );
  const expected = useMemo(() => flat.map((w) => matchKey(w.text)), [flat]);
  const total = flat.length;
  const passageId = passage ? `${passage.chapter}:${passage.from}-${passage.to}` : '';

  const speech = useRef(loadSpeechRecognitionRuntime()?.ExpoSpeechRecognitionModule ?? null).current;
  const mounted = useRef(true);
  // Matching state. `base` is how many words were showing when the current phrase began.
  const m = useRef({ shown: 0, base: 0, prefix: [] as string[], skip: 0, phrase: 0, listening: false });
  const expectedRef = useRef(expected);
  expectedRef.current = expected;
  const supportRef = useRef(support);
  supportRef.current = support;
  const activeRef = useRef(active);
  activeRef.current = active;
  // `starting`: a press is waiting on the permission answer. `started`: the microphone has been
  // asked for at least once. `staleEnd`: a session was dropped and its ending is still to come.
  const flight = useRef({ starting: false, started: false, staleEnd: false });

  /** Drops the session at once. Its late ending must not be mistaken for the next session's. */
  const letGo = useCallback(() => {
    if (!flight.current.started) return;
    if (m.current.listening) flight.current.staleEnd = true;
    try {
      speech?.abort();
    } catch {
      // Nothing was running.
    }
  }, [speech]);

  const setListen = useCallback((on: boolean) => {
    m.current.listening = on;
    setListening(on);
  }, []);

  const forget = useCallback(() => {
    if (m.current.listening) letGo();
    m.current = { shown: 0, base: 0, prefix: [], skip: 0, phrase: 0, listening: false };
    setListening(false);
    setShown(0);
    setHelpedAt(new Set());
  }, [letGo]);

  const show = useCallback(
    (count: number) => {
      m.current.shown = count;
      setShown(count);
      if (count >= expectedRef.current.length && m.current.listening) {
        speech?.stop();
        setListen(false);
      }
    },
    [speech, setListen],
  );

  const check = useCallback(async () => {
    const answer = await reciteSupport();
    if (mounted.current) setSupport(answer);
  }, []);

  useEffect(() => {
    mounted.current = true;
    void check();
    return () => {
      mounted.current = false;
    };
  }, [check]);

  // A new passage starts from nothing; leaving the screen lets go of the microphone.
  useEffect(() => {
    forget();
    return () => {
      letGo();
      m.current.listening = false;
    };
  }, [passageId, forget, letGo]);

  // Another tab or screen is in front: the microphone goes, the words already shown stay.
  useEffect(() => {
    if (active || !m.current.listening) return;
    letGo();
    setListen(false);
  }, [active, letGo, setListen]);

  useEffect(() => {
    if (!speech) return;
    const subs = [
      speech.addListener('result', (event) => {
        if (!mounted.current || !m.current.listening) return;
        const s = m.current;
        const heard = heardWords(event.results[0]?.transcript ?? '');
        // Some phones repeat the whole session in each result; drop what was already counted.
        const phrase = startsWith(heard, s.prefix) ? heard.slice(s.prefix.length) : heard;
        const count = Math.max(s.shown, advance(expectedRef.current, s.base, phrase.slice(Math.min(s.skip, phrase.length))));
        s.phrase = phrase.length;
        if (event.isFinal) {
          s.base = count;
          s.prefix = heard;
          s.skip = 0;
          s.phrase = 0;
        }
        if (count !== s.shown) show(count);
      }),
      // A session that begins proves every earlier one has ended.
      speech.addListener('start', () => {
        flight.current.staleEnd = false;
      }),
      speech.addListener('end', () => {
        if (flight.current.staleEnd) {
          flight.current.staleEnd = false;
          return;
        }
        if (mounted.current) setListen(false);
      }),
      speech.addListener('error', (event) => {
        if (!mounted.current || event.error === 'aborted') return;
        noteReciteError(event.error, event.message);
        flight.current.staleEnd = false;
        setListen(false);
        if (event.error === 'not-allowed') setSupport('denied');
        if (event.error === 'language-not-supported' || event.error === 'service-not-allowed') setSupport('unavailable');
      }),
    ];
    // Expo Go has only a stand-in for the speech module, whose addListener returns nothing.
    return () => subs.forEach((sub) => sub?.remove());
  }, [speech, show, setListen]);

  // Leaving the app lets go of the microphone. Coming back from Settings or the system's
  // download: ask the phone again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        if (m.current.listening) {
          letGo();
          setListen(false);
        }
        return;
      }
      if (!speech) return;
      if (supportRef.current === 'needs-download') void check();
      if (supportRef.current === 'denied') {
        speech
          .getPermissionsAsync()
          .then((p) => {
            if (p.granted && mounted.current) void check();
          })
          .catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [speech, check, letGo, setListen]);

  const toggle = useCallback(async () => {
    if (!speech || supportRef.current !== 'ready' || expectedRef.current.length === 0) return;
    if (flight.current.starting) return;
    if (m.current.listening) {
      speech.stop();
      return;
    }
    if (!activeRef.current || m.current.shown >= expectedRef.current.length) return;
    flight.current.starting = true;
    try {
      const permission = await speech.requestPermissionsAsync();
      // The screen may have been left while the phone was asking.
      if (!mounted.current || !activeRef.current) return;
      if (!permission.granted) {
        setSupport('denied');
        return;
      }
      const s = m.current;
      s.base = s.shown;
      s.prefix = [];
      s.skip = 0;
      s.phrase = 0;
      flight.current.started = true;
      speech.start({
        lang: reciteLocale(),
        interimResults: true,
        continuous: true,
        requiresOnDeviceRecognition: true,
        addsPunctuation: false,
        recordingOptions: { persist: false },
      });
      setListen(true);
    } catch {
      setListen(false);
    } finally {
      flight.current.starting = false;
    }
  }, [speech, setListen]);

  const peek = useCallback(() => {
    const s = m.current;
    if (s.shown >= expectedRef.current.length) return;
    const at = s.shown;
    setHelpedAt((prev) => new Set(prev).add(at));
    // Listening carries on after the helped word; what this phrase already gave is spent.
    s.base = at + 1;
    s.skip = s.phrase;
    show(at + 1);
  }, [show]);

  const download = useCallback(async () => {
    if (!speech || supportRef.current !== 'needs-download') return;
    try {
      await speech.androidTriggerOfflineModelDownload({ locale: RECITE_LOCALE });
      await check();
    } catch {
      if (mounted.current) setSupport('unavailable');
    }
  }, [speech, check]);

  const complete = total > 0 && shown >= total;
  const words = useMemo(
    () =>
      flat.map((w, i) => ({
        ...w,
        state: (i < shown ? (helpedAt.has(i) ? 'helped' : 'said') : i === shown ? 'current' : 'hidden') as ReciteWordState,
      })),
    [flat, shown, helpedAt],
  );

  return {
    support,
    listening,
    words,
    said: Math.min(shown, total),
    total,
    helped: helpedAt.size,
    complete,
    toggle: () => void toggle(),
    peek,
    restart: forget,
    download: () => void download(),
  };
}
