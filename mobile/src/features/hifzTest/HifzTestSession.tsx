import { useIsFocused } from 'expo-router';
import { useEffect, useReducer, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { inMvp } from '../mvp';
import { openPhoneSettings, reciteBlocked, ReciteWords, reciteStatus } from '../recite/ReciteWords';
import { reciteSupport } from '../recite/reciteSupport';
import type { RecitePassage } from '../recite/useRecitePassage';
import { useReciteSession, type ReciteView } from '../recite/useReciteSession';
import { mergeTallies, talliesFromRecite, talliesFromTest, type AyahTally } from './grade';
import { HiddenWords } from './HiddenWords';
import { initialTestState, testReducer, untested, type HideUnit, type TestAction } from './hifzTest';
import { TIMER_STEPS_MS, useRevealTimer } from './useRevealTimer';

export type RevealMode = 'tap' | 'timer' | 'recite';

export interface HifzTestSessionProps {
  passage: RecitePassage;
  unit: HideUnit;
  reveal: RevealMode;
  /** Timed mode: ms between reveals. Defaults to the middle step for the unit. */
  timerMs?: number;
  /** Called once when the passage is complete, with tallies ready for grading. */
  onDone: (tallies: AyahTally[]) => void;
}

export type ReciteSupportState = 'checking' | 'ready' | 'unavailable';

/**
 * Whether reciting can be offered: the app includes it and this build's own listener loads its
 * model (iOS only for now). Asked once and only when `enabled`. Answering loads the model, so it
 * loads as soon as a screen that offers reciting opens (the hifz test and method setup screens,
 * through useReciteReady), even if the learner then taps or times instead, and it stays loaded
 * for the rest of the app run. It moves from 'checking' to its answer a single time and then
 * stays there.
 */
export function useReciteSupportState(enabled = true): ReciteSupportState {
  const eligible = enabled && inMvp('recite');
  const [state, setState] = useState<ReciteSupportState>(eligible ? 'checking' : 'unavailable');
  useEffect(() => {
    if (!eligible) return;
    let live = true;
    void reciteSupport().then((answer) => {
      if (live) setState(answer);
    });
    return () => {
      live = false;
    };
  }, [eligible]);
  return eligible ? state : 'unavailable';
}

/** inMvp('recite') && reciteSupport() === 'ready'; false while checking. */
export function useReciteReady(enabled = true): boolean {
  return useReciteSupportState(enabled) === 'ready';
}

/** The small spinner shown while the passage or the support check is loading; `note` says what the wait is for. */
export function Loading({ note }: { note?: string } = {}) {
  const j = useJariya();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={note ?? copy.grammarLoading} style={styles.loading}>
      <ActivityIndicator color={j.soft} />
      {note ? <Text style={[styles.loadingNote, { color: j.soft }]}>{note}</Text> : null}
    </View>
  );
}

/**
 * One Hifz test of a passage. For recitation the support check settles first (a brief loading
 * state); the mode is then fixed for the whole test: recite if the phone is ready, otherwise tap.
 * The recite child is the only place the speech session is created.
 */
export function HifzTestSession({ passage, unit, reveal, timerMs, onDone }: HifzTestSessionProps) {
  const support = useReciteSupportState(reveal === 'recite');
  if (reveal === 'recite') {
    if (support === 'checking') return <Loading note={copy.reciteGettingReady} />;
    if (support === 'ready') return <ReciteTest passage={passage} unit={unit} onDone={onDone} />;
  }
  return <TestRun passage={passage} unit={unit} timed={reveal === 'timer'} timerMs={timerMs} onDone={onDone} />;
}

/**
 * A recited test that can still be finished by tapping. If recitation cannot run (the passage's reference does not
 * match, or the microphone is refused), the learner may carry on with the tap test for the ayat not yet recited:
 * what was recited keeps its grading (help and slips are hints), the rest is graded as a tap test, and the two
 * are reported together.
 */
function ReciteTest({ passage, unit, onDone }: Pick<HifzTestSessionProps, 'passage' | 'unit' | 'onDone'>) {
  const [tap, setTap] = useState<{ rest: RecitePassage; recited: AyahTally[] } | null>(null);

  if (tap) {
    return (
      <TestRun
        passage={tap.rest}
        unit={unit}
        timed={false}
        onDone={(tallies) => onDone(mergeTallies([...tap.recited, ...tallies]))}
      />
    );
  }

  const tapInstead = (words: ReciteView['words']) => {
    // An ayah counts as recited only when every one of its words was said or helped.
    const pending = new Set(words.filter((w) => w.state !== 'said' && w.state !== 'helped').map((w) => w.ayah));
    const rest = { ...passage, ayat: passage.ayat.filter((a) => pending.has(a.number)) };
    if (rest.ayat.length === 0) return;
    const recited = talliesFromRecite({ words: words.filter((w) => !pending.has(w.ayah)) }, passage);
    setTap({ rest, recited });
  };
  return <ReciteRun passage={passage} onDone={onDone} onTapInstead={tapInstead} />;
}

type TestRunProps = { passage: RecitePassage; unit: HideUnit; timed: boolean; timerMs?: number; onDone: HifzTestSessionProps['onDone'] };

/** Tap and timed tests: the passage is hidden and revealed by buttons or by the clock. */
function TestRun({ passage, unit, timed, timerMs, onDone }: TestRunProps) {
  const j = useJariya();
  const [state, dispatch] = useReducer(testReducer, undefined, () => initialTestState(passage, unit));
  const [playing, setPlaying] = useState(true);
  // Bumped by anything the learner does that moves the test, so the clock starts a full step again.
  const [resetKey, setResetKey] = useState(0);
  const focused = useIsFocused();
  const finished = useRef(false);
  const lastCursor = useRef(state.cursor);

  const manual = (action: TestAction) => {
    dispatch(action);
    setResetKey((k) => k + 1);
  };

  useRevealTimer({
    running: timed && playing && focused && !state.complete,
    intervalMs: timerMs ?? TIMER_STEPS_MS[unit][1],
    onTick: () => dispatch({ type: 'reveal' }),
    resetKey,
  });

  useEffect(() => {
    if (state.cursor === lastCursor.current) return;
    lastCursor.current = state.cursor;
    void (state.complete ? haptics.complete() : haptics.tick());
  }, [state.cursor, state.complete]);

  const hint = () => {
    const next = state.words[state.cursor];
    // The first press shows the word faintly; a press after that also says it.
    if (next && state.help[state.cursor] >= 1 && next.audioUrl) void usePlayer.getState().playWord(next.audioUrl);
    manual({ type: 'hint' });
  };
  const pressWord = (index: number) => {
    if (state.marks[index] === 'hidden') {
      if (timed) manual({ type: 'startFrom', index });
      return;
    }
    dispatch({ type: 'toggleMissed', index });
  };
  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    onDone(talliesFromTest(state));
  };

  return (
    <View style={styles.run}>
      <HiddenWords state={state} untested={untested(state)} onPressWord={pressWord} pressHiddenToStart={timed} />
      {state.complete ? (
        <View style={styles.controls}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
            {copy.hifzTestMissedHint}
          </Text>
          <ActionButton label={copy.done} variant="filled" onPress={finish} />
        </View>
      ) : timed ? (
        <View style={styles.controls}>
          <ActionButton
            label={playing ? copy.hifzTestPause : copy.hifzTestResume}
            variant="filled"
            icon={playing ? 'pause' : 'play'}
            onPress={() => setPlaying((p) => !p)}
          />
        </View>
      ) : (
        <View style={styles.controls}>
          <ActionButton label={copy.hifzTestShowNext} variant="filled" onPress={() => manual({ type: 'reveal' })} />
          <ActionButton label={copy.hifzTestHint} variant="tinted" onPress={hint} />
          <ActionButton label={copy.hifzTestDontKnow} variant="tinted" onPress={() => manual({ type: 'dontKnow' })} />
        </View>
      )}
    </View>
  );
}

/** Recitation: the phone follows the learner; Help me is the session's peek. */
export function ReciteRun({
  passage,
  onDone,
  onTapInstead,
}: {
  passage: RecitePassage;
  onDone: HifzTestSessionProps['onDone'];
  /** When given, a blocked run offers this way forward: the words as they stand, to finish by tapping. */
  onTapInstead?: (words: ReciteView['words']) => void;
}) {
  const j = useJariya();
  const view = useReciteSession(passage, useIsFocused());
  const finished = useRef(false);
  const complete = view.complete;
  const words = view.words;

  useEffect(() => {
    if (!complete || finished.current) return;
    finished.current = true;
    void haptics.complete();
    onDone(talliesFromRecite({ words }, passage));
  }, [complete, words, passage, onDone]);

  if (view.support === 'checking') return <Loading note={copy.reciteGettingReady} />;
  const blocked = reciteBlocked(view.support);
  const status = reciteStatus(view, passage.ayat.length);
  return (
    <View style={styles.run}>
      <ReciteWords words={view.words} />
      {blocked ? (
        <View style={styles.controls}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.ink }]}>
            {blocked}
          </Text>
          {view.support === 'denied' ? (
            <ActionButton label={copy.reciteOpenSettings} variant="filled" icon="settings" onPress={openPhoneSettings} />
          ) : null}
          {onTapInstead ? (
            <ActionButton
              label={copy.hifzTestTapInstead}
              variant={view.support === 'denied' ? 'tinted' : 'filled'}
              onPress={() => onTapInstead(words)}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.controls}>
          <View accessibilityLiveRegion="polite" style={styles.status}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.statusTitle, { color: j.ink }]}>
              {status.title}
            </Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
              {status.sub}
            </Text>
            {status.slips ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
                {status.slips}
              </Text>
            ) : null}
          </View>
          {view.complete ? null : (
            <>
              <ActionButton
                label={view.listening ? copy.reciteStop : copy.reciteStart}
                variant="filled"
                icon={view.listening ? 'stop' : 'mic'}
                onPress={view.toggle}
              />
              <ActionButton
                label={copy.hifzTestHint}
                variant="tinted"
                onPress={() => {
                  void haptics.tick();
                  view.peek();
                }}
              />
            </>
          )}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
            {copy.recitePrivacy}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  run: { gap: 16 },
  controls: { gap: 10 },
  loading: { minHeight: 96, alignItems: 'center', justifyContent: 'center', gap: 10 },
  loadingNote: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 21, textAlign: 'center' },
  status: { gap: 4 },
  statusTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
});
