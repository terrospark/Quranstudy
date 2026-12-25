import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import {
  loadReference,
  micPermission,
  onStopped,
  onSymbols,
  playCorrection,
  requestMic,
  startListening,
  stopListening,
} from '../../native/jariyaRecite';
import { expectedForPassage, parseOpeners, parseSurahReference } from './engine/reference';
import { createTracker, type Tracker, type TrackerSnapshot } from './engine/tracker';
import type { ExpectedWord, Openers, SurahReference, SymbolEvent } from './engine/types';
import { reciteSupport } from './reciteSupport';
import type { RecitePassage } from './useRecitePassage';

/**
 * Why listening is off when the learner did not turn it off: the phone took the microphone (a call, Siri, another
 * app, headphones connecting), the audio or the model failed, or the start itself failed. The reason only, never
 * anything heard.
 */
export type ReciteStopNote = 'interrupted' | 'audio' | 'model' | 'quiet' | 'start-failed';

/**
 * `retry`: the word to say next went amber (a confirmed mistake or skip) and waits to be said right.
 * `correcting`: after CORRECT_AFTER_TRIES wrong tries the word is shown and recited for the learner, who says it next.
 */
export type ReciteWordState = 'hidden' | 'current' | 'retry' | 'correcting' | 'said' | 'helped';

export interface ReciteWord {
  key: string;
  text: string;
  /** The word's glyph and its printed page, for drawing only: matching uses `text`. */
  codeV2?: string;
  page?: number;
  ayah: number;
  state: ReciteWordState;
  slipped: boolean;
  paused: boolean;
  corrected: boolean;
}

export interface ReciteView {
  support: 'checking' | 'ready' | 'unavailable' | 'denied';
  listening: boolean;
  /**
   * `text` is the API's own; it is shown only once the word is said or helped. `slipped`: the word went amber
   * before it was said. `paused`: the learner stopped (KNOT_MS of audio) before it. `corrected`: the reciter said
   * it for them (a helped word that is not `corrected` was peeked).
   * Cells take these as plain values (not the object), so a cell whose word did not change does not redraw.
   */
  words: ReciteWord[];
  /** Words showing, with or without help. */
  said: number;
  total: number;
  helped: number;
  /** Words that went amber before they were said. */
  slips: number;
  complete: boolean;
  /** Set when listening ended or could not begin by itself; cleared when the learner starts again. */
  stopNote: ReciteStopNote | null;
  /** Wrong tries at the current word (deepens the smudge on the page). */
  tries: number;
  toggle: () => void;
  peek: () => void;
  restart: () => void;
}

/**
 * Each listening session's clock starts again at 0, so a resumed session's times are moved on past the last
 * one's, with this gap between.
 * Why: the tracker only takes symbols later than those it has, and a gap longer than PAUSE_MS reads as the
 * pause it really was, so the word after it may take its start form.
 */
const RESUME_GAP_MS = 1000;
/** How long an answered permission waits for the app to be back in front (Android). */
const RETURN_WAIT_MS = 2000;

/** __DEV__ only: a p90 of the word latency is logged after every this many words. */
const LATENCY_BATCH = 20;

// Reference files, parsed once per app run (a surah's is the same for every passage in it).
const surahReferences = new Map<number, Promise<SurahReference>>();
let openersReference: Promise<Openers> | null = null;

function surahReference(chapter: number): Promise<SurahReference> {
  let ref = surahReferences.get(chapter);
  if (!ref) {
    ref = loadReference(chapter).then(parseSurahReference);
    surahReferences.set(chapter, ref);
    ref.catch(() => surahReferences.delete(chapter));
  }
  return ref;
}

function openersFile(): Promise<Openers> {
  if (!openersReference) {
    const ref = loadReference(0).then(parseOpeners);
    openersReference = ref;
    ref.catch(() => {
      if (openersReference === ref) openersReference = null;
    });
  }
  return openersReference;
}

interface Plan {
  words: ExpectedWord[];
  openers: Openers;
  firstIsBasmalah: boolean;
}

/** What the passage should sound like; null when a file is missing or does not match the passage's words. */
async function planFor(passage: RecitePassage): Promise<Plan | null> {
  try {
    const [surah, openers] = await Promise.all([surahReference(passage.chapter), openersFile()]);
    return {
      words: expectedForPassage(passage, new Map([[passage.chapter, surah]])),
      openers,
      // R4: at 1:1 the basmalah is the passage's first ayah, to be followed rather than skipped as an opener.
      firstIsBasmalah: passage.chapter === 1 && passage.from === 1,
    };
  } catch {
    return null;
  }
}

/** The same event on a clock moved on by `by` ms. */
function shifted(e: SymbolEvent, by: number): SymbolEvent {
  if (by === 0) return e;
  return {
    windowStartMs: e.windowStartMs + by,
    windowEndMs: e.windowEndMs + by,
    emittedMs: e.emittedMs + by,
    symbols: e.symbols.map((s) => ({ ...s, tMs: s.tMs + by })),
  };
}

function p90(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.9) - 1)]!;
}

function wordState(snap: TrackerSnapshot | null, i: number): ReciteWordState {
  const cursor = snap?.cursor ?? 0;
  if (i < cursor) return snap!.states[i] === 'helped' ? 'helped' : 'said';
  if (i > cursor) return 'hidden';
  if (snap?.correcting) return 'correcting';
  return snap?.retry ? 'retry' : 'current';
}

/** Mutable session state, touched only by callbacks and effects. */
interface Live {
  mounted: boolean;
  active: boolean;
  plan: Plan | null;
  tracker: Tracker | null;
  /** asking: waiting on the microphone permission. starting: startListening() is on its way. */
  phase: 'idle' | 'asking' | 'starting' | 'listening';
  /** Bumped whenever listening is let go, so a start still on its way knows it is stale. */
  gen: number;
  /** Added to this session's times (see RESUME_GAP_MS). */
  offsetMs: number;
  /** The last window's end on the tracker's clock, null until one arrives. */
  lastEndMs: number | null;
  /** The snapshot last shown. */
  shown: TrackerSnapshot | null;
  latencies: number[];
  /** The word index whose correction has been played, so each word is recited for the learner once. */
  corrected: number;
  /** Set while an answered permission waits for the app to be back in front (Android). */
  onReturn?: () => void;
}

/**
 * Follows a recitation with Jariya's own listener (src/native/jariyaRecite.ts). The model runs on the phone and
 * this hook gets only the sounds it heard, which live in its memory while they are compared: they are never
 * stored, logged or sent, and reciting changes no memorization status.
 *
 * `active` is whether the screen is in front; the microphone is let go the moment it is not, or the moment the
 * app leaves the foreground. Words already said stay said.
 */
export function useReciteSession(passage: RecitePassage | null, active = true): ReciteView {
  const passageId = passage ? `${passage.chapter}:${passage.from}-${passage.to}` : '';
  const [engine, setEngine] = useState<'checking' | 'ready' | 'unavailable'>('checking');
  const [denied, setDenied] = useState(false);
  // Per passage: whether its reference matched, what the tracker shows, and whether the microphone is on.
  const [prepared, setPrepared] = useState<'ready' | 'unavailable' | null>(null);
  const [snap, setSnap] = useState<TrackerSnapshot | null>(null);
  const [listening, setListening] = useState(false);
  const [stopNote, setStopNote] = useState<ReciteStopNote | null>(null);

  // A new passage starts from nothing; a screen no longer in front is not listening.
  const [passageShown, setPassageShown] = useState(passageId);
  if (passageShown !== passageId) {
    setPassageShown(passageId);
    setPrepared(null);
    setSnap(null);
    setListening(false);
    setStopNote(null);
  }
  const [wasActive, setWasActive] = useState(active);
  if (wasActive !== active) {
    setWasActive(active);
    if (!active) {
      setListening(false);
      setStopNote(null);
    }
  }

  const live = useRef<Live>({
    mounted: false,
    active,
    plan: null,
    tracker: null,
    phase: 'idle',
    gen: 0,
    offsetMs: 0,
    lastEndMs: null,
    shown: null,
    latencies: [],
    corrected: -1,
  });
  const passageRef = useRef(passage);
  // Each word's recitation, by tracker index, for the correction after the third wrong try.
  const audioUrls = useRef<(string | null)[]>([]);
  useEffect(() => {
    audioUrls.current = (passage?.ayat ?? []).flatMap((a) => a.words.map((w) => w.audioUrl));
  }, [passage]);

  /** Lets go of the microphone at once; a start still on its way is stopped natively right after it. */
  const letGo = useCallback(() => {
    const l = live.current;
    if (l.phase === 'starting' || l.phase === 'listening') stopListening();
    l.phase = 'idle';
    l.gen++;
  }, []);

  const show = useCallback((next: TrackerSnapshot | null) => {
    live.current.shown = next;
    setSnap(next);
  }, []);

  /** A new tracker for the passage, following from its first word. */
  const renew = useCallback(() => {
    const l = live.current;
    l.tracker = l.plan ? createTracker(l.plan.words, l.plan.openers, { firstIsBasmalah: l.plan.firstIsBasmalah }) : null;
    l.offsetMs = 0;
    l.lastEndMs = null;
    l.latencies = [];
    l.corrected = -1;
    show(l.tracker?.snapshot() ?? null);
  }, [show]);

  useEffect(() => {
    passageRef.current = passage;
  }, [passage]);

  useEffect(() => {
    const l = live.current;
    l.mounted = true;
    let on = true;
    void reciteSupport().then((answer) => {
      if (on) setEngine(answer);
    });
    return () => {
      on = false;
      l.mounted = false;
      letGo();
    };
  }, [letGo]);

  // The passage's reference: loaded once the engine is ready, and again for each new passage.
  useEffect(() => {
    const current = passageRef.current;
    if (engine !== 'ready' || !current) return;
    const l = live.current;
    let on = true;
    void planFor(current).then((plan) => {
      if (!on) return;
      l.plan = plan;
      renew();
      setPrepared(plan ? 'ready' : 'unavailable');
    });
    return () => {
      on = false;
      letGo();
      l.plan = null;
      l.tracker = null;
    };
  }, [engine, passageId, letGo, renew]);

  // Another tab or screen is in front: the microphone goes, the words already shown stay.
  useEffect(() => {
    live.current.active = active;
    if (!active) letGo();
  }, [active, letGo]);

  useEffect(() => {
    const subs = [
      onSymbols((raw) => {
        const l = live.current;
        if (l.phase !== 'listening' || !l.tracker) return;
        const e = shifted(raw, l.offsetMs);
        l.lastEndMs = e.windowEndMs;
        const before = l.shown;
        const next = l.tracker.push(e);
        if (__DEV__ && next.lastSaidEndMs != null && next.lastSaidEndMs !== before?.lastSaidEndMs) {
          // Timing numbers only: never what was heard or which word.
          const ms = Math.round(e.emittedMs - next.lastSaidEndMs);
          l.latencies.push(ms);
          console.log(`[recite] word latency ${ms} ms (decode lag ${Math.round(e.emittedMs - e.windowEndMs)} ms)`);
          if (l.latencies.length % LATENCY_BATCH === 0) {
            console.log(`[recite] word latency p90 ${p90(l.latencies.slice(-LATENCY_BATCH))} ms`);
          }
        }
        if (next.correcting && l.corrected !== next.cursor) {
          // Third wrong try: the reciter says the word (the microphone is muted natively while it plays).
          l.corrected = next.cursor;
          const url = audioUrls.current[next.cursor];
          if (url) void playCorrection(url);
        }
        if (next.cursor !== before?.cursor || next.retry !== before.retry || next.correcting !== before.correcting || next.tries !== before.tries) show(next);
        else l.shown = next;
        if (next.cursor >= next.states.length) {
          letGo();
          setListening(false);
        }
      }),
      // An interruption, or the audio or model failing: listening has ended natively; one tap starts it again.
      // The notice carries no session, so one arriving while a start is on its way may belong to the last
      // session: stop natively too, so that start never leaves the microphone on with nothing following it.
      onStopped(({ reason }) => {
        const l = live.current;
        if (l.phase !== 'starting' && l.phase !== 'listening') return;
        if (l.phase === 'starting') stopListening();
        l.phase = 'idle';
        l.gen++;
        setListening(false);
        setStopNote(reason);
      }),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, [letGo, show]);

  // Leaving the app lets go of the microphone. The permission prompt makes an iPhone app inactive, so only that
  // is left alone while asking; going to the background lets go, which also drops a pending ask. On Android the
  // prompt itself reads as the background, so there an ask is left alone and toggle() waits for the app's return.
  // Coming back from Settings after a refusal: ask the phone again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const l = live.current;
      if (state !== 'active') {
        // The phone may report its own 'interrupted' stop before this event arrives; leaving is the
        // learner's doing, so no "listening stopped" note should be waiting when they come back.
        setStopNote(null);
        const prompting = Platform.OS === 'android' && l.phase === 'asking';
        if (!prompting && (state === 'background' || l.phase === 'starting' || l.phase === 'listening')) {
          letGo();
          setListening(false);
        }
        return;
      }
      l.onReturn?.();
      if (denied) {
        micPermission()
          .then((p) => {
            if (p === 'granted' && live.current.mounted) setDenied(false);
          })
          .catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [denied, letGo]);

  const support: ReciteView['support'] =
    engine !== 'ready'
      ? engine
      : passage && prepared !== 'ready'
        ? (prepared ?? 'checking')
        : denied
          ? 'denied'
          : 'ready';

  const toggle = useCallback(async () => {
    const l = live.current;
    if (support !== 'ready' || !l.tracker) return;
    if (l.phase === 'listening') {
      letGo();
      setListening(false);
      return;
    }
    if (l.phase !== 'idle' || !l.active) return;
    const at = l.tracker.snapshot();
    if (at.cursor >= at.states.length) return;
    const gen = l.gen;
    l.phase = 'asking';
    setStopNote(null);
    try {
      const permission = await micPermission();
      const granted = permission === 'granted' || (permission === 'undetermined' && (await requestMic()) === 'granted');
      // Android answers while the app still counts as in the background, just before it is back in front.
      if (Platform.OS === 'android' && AppState.currentState === 'background') {
        await new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, RETURN_WAIT_MS);
          l.onReturn = () => {
            clearTimeout(timer);
            resolve();
          };
        });
        l.onReturn = undefined;
      }
      // The screen, or the app, may have been left while the phone was asking.
      if (!l.mounted || l.gen !== gen || !l.active || AppState.currentState === 'background') return;
      if (!granted) {
        setDenied(true);
        return;
      }
      l.phase = 'starting';
      l.offsetMs = l.lastEndMs == null ? 0 : l.lastEndMs + RESUME_GAP_MS;
      await startListening();
      // Let go of meanwhile: its stop runs natively after this start, so nothing is listening.
      if (l.gen !== gen) return;
      l.phase = 'listening';
      setListening(true);
    } catch {
      if (l.gen === gen) {
        setListening(false);
        setStopNote('start-failed');
      }
    } finally {
      if (l.gen === gen && l.phase !== 'listening') l.phase = 'idle';
    }
  }, [support, letGo]);
  const toggleNow = useCallback(() => void toggle(), [toggle]);

  const peek = useCallback(() => {
    const t = live.current.tracker;
    if (!t) return;
    const at = t.snapshot();
    if (at.cursor >= at.states.length) return;
    const next = t.help();
    show(next);
    if (next.cursor >= next.states.length) {
      letGo();
      setListening(false);
    }
  }, [letGo, show]);

  const restart = useCallback(() => {
    letGo();
    setListening(false);
    setStopNote(null);
    renew();
  }, [letGo, renew]);

  const flat = useMemo(
    () => (passage?.ayat ?? []).flatMap((a) => a.words.map((w) => ({ key: w.key, text: w.text, codeV2: w.codeV2, page: w.page, ayah: a.number }))),
    [passage],
  );
  const words = useMemo(
    () =>
      flat.map(
        (w, i): ReciteWord => ({
          ...w,
          state: wordState(snap, i),
          slipped: snap?.slipped[i] ?? false,
          paused: snap?.pausedBefore[i] ?? false,
          corrected: snap?.corrected[i] ?? false,
        }),
      ),
    [flat, snap],
  );
  const total = flat.length;
  const said = Math.min(snap?.cursor ?? 0, total);

  return {
    support,
    listening,
    words,
    said,
    total,
    helped: snap?.states.filter((s) => s === 'helped').length ?? 0,
    slips: snap?.slipped.filter(Boolean).length ?? 0,
    complete: total > 0 && said >= total,
    stopNote,
    tries: snap?.tries ?? 0,
    toggle: toggleNow,
    peek,
    restart,
  };
}
