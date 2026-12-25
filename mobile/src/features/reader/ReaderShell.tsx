import { router } from '../../navigation/router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { readerSwiftUI } from '../../ui/swift/readerLook';
import type { HintId } from '../hints';
import { useAyahSelection } from './ayahSelection';
import { MotionChooser, PagePanel, ReaderDock, ReaderDockSwift, ReaderRail, ReadingOptionsSheet } from './dock';
import type { DockSlot } from './dock/anchorX';
import type { AutoScrollSpeed, DockMotion, ReaderDockProps } from './dock/types';
import { listenText } from './listenText';
import { MeaningRibbon } from './MeaningRibbon';
import { readerHasRail } from './mushafLayout';
import { MATCH_APP_PAPER, MUSHAF_PAPER_IDS, MUSHAF_STYLES, matchAppStyle } from './mushafStyles';
import { changeMushafMotion } from './ReadingModeSwitch';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings, type ReaderSurface } from './readerSettings';
import { HINT_CONTROL, readerEligibleHints, readerQuiet, recordFirst, tipsMayStart } from './readerHints';
import { ReaderTips } from './ReaderTips';
import { useRootThread } from './rootThread';
import { usePlayAction } from './usePlayAction';
import { voiceCommandsReady } from './VoiceCommandSheet';
import { VoiceCommands, type VoiceScreen } from './VoiceCommands';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

/** Roughly the dock's height with its margins, for laying things out above it before it measures. */
export const DOCK_ESTIMATE = 88;
/** Minutes per juz for each auto-scroll speed. */
const PACE: Record<Exclude<AutoScrollSpeed, 'off'>, number> = { slow: 40, steady: 30, fast: 20 };
const NEXT_SPEED: Record<AutoScrollSpeed, AutoScrollSpeed> = { off: 'slow', slow: 'steady', steady: 'fast', fast: 'off' };

interface TimedScroll {
  running: boolean;
  start: () => void;
  stop: () => void;
  minutesPerJuz: number;
  faster: () => void;
  slower: () => void;
}

/**
 * Drives a timed auto-scroll from the "Aa Page" panel's speed: starts it, steps its pace to the
 * speed's minutes per juz, and stops it at Off. When the scroll stops on its own (a drag, playback),
 * `onStopped` sets the speed back to Off.
 */
export function usePacedAutoScroll(auto: TimedScroll, speed: AutoScrollSpeed, onStopped: () => void) {
  const started = useRef(false);
  const paced = useRef<AutoScrollSpeed>('off');
  useEffect(() => {
    if (speed === 'off' || !auto.running) paced.current = 'off';
    if (speed === 'off') {
      started.current = false;
      if (auto.running) auto.stop();
      return;
    }
    if (!auto.running) {
      if (started.current) {
        started.current = false;
        onStopped();
      } else auto.start();
      return;
    }
    started.current = true;
    // Step to the speed's pace once; after that the reader's own − and + stand.
    if (paced.current === speed) return;
    const target = PACE[speed];
    if (auto.minutesPerJuz > target) auto.faster();
    else if (auto.minutesPerJuz < target) auto.slower();
    else paced.current = speed;
  });
}

interface Props {
  chapter: number;
  surface: ReaderSurface;
  /** The ayah the reader is on in this surah, for Play and Meaning. */
  visibleVerse: () => number | null;
  /** False while the page is tapped clear of chrome. */
  revealed: boolean;
  /** The bottom safe-area inset. */
  bottomInset: number;
  /** False while another screen is pushed over the Reader: its tips wait. */
  focused?: boolean;
  /** Where the header ends, from the top of the screen: the hints that belong to it sit under it. */
  headerBottom: number;
  autoScroll: AutoScrollSpeed;
  onAutoScroll: (speed: AutoScrollSpeed) => void;
  /** The ayat are on the screen. Until they are, tips wait and a failed recitation says nothing: the ayat's own card speaks for both. */
  ayatShown?: boolean;
  /** The rest of the surah's ayat failed to load, under the ones already shown. */
  ayatError?: Error | null;
  /** Asks again for everything that failed, not the recitation alone. */
  onRetryAll?: () => void;
  /** The Learner has scrolled this Reader at least once. */
  scrolled?: boolean;
  screenReader?: boolean;
  /** Something else covers the page (a sheet, the size readout): tips wait. */
  busy?: boolean;
  /** The ribbon's "From here": recite from the tapped ayah. */
  onFromHere?: (verseKey: string) => void;
  /** Opens the folded chrome again from the dock's pill. */
  onExpand?: () => void;
}

/**
 * The reader's bottom controls: the glass dock on a phone (the rail at the side of a wide iPad),
 * its "Aa Page" panel, the meaning ribbon for a tapped ayah, the reading options sheet, the
 * first-run Pages-or-Scroll chooser, the voice sheet and the first-use tips.
 */
export function ReaderShell({ chapter, surface, visibleVerse, revealed, bottomInset, focused = true, headerBottom, autoScroll, onAutoScroll, busy = false, ayatShown = true, ayatError = null, onRetryAll, scrolled = false, screenReader = false, onFromHere, onExpand }: Props) {
  const j = useJariya();
  const { width, height } = useContentDimensions();
  const swift = readerSwiftUI();
  const study = surface === 'study';
  const rail = !study && readerHasRail(width, height);

  const script = useReaderSettings((s) => s.script);
  const tajweed = useReaderSettings((s) => s.tajweed);
  const recallMode = useReaderSettings((s) => s.recallMode);
  const fontScale = useReaderSettings((s) => s.fontScale);
  const paperId = useReaderSettings((s) => s.mushafStyle);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const dimWhilePlaying = useReaderSettings((s) => s.dimWhilePlaying);
  const mushafMotion = useReaderSettings((s) => s.mushafMotion);
  const motionChosen = useReaderSettings((s) => s.motionChosen);
  const selected = useAyahSelection((s) => s.verseKey);
  const wordOpen = useRootThread((s) => s.loc !== null);

  const { play, playing, loading, disabled, error, retry } = usePlayAction(chapter, visibleVerse);
  const [panelOpen, setPanelOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceReady] = useState(voiceCommandsReady);
  const [chooserMotion, setChooserMotion] = useState<DockMotion>(mushafMotion);
  const [dockHeight, setDockHeight] = useState(DOCK_ESTIMATE);
  // The hint on screen, so the control it points at can breathe.
  const [hinted, setHinted] = useState<HintId | null>(null);

  const settings = useReaderSettings.getState();
  const canTajweed = script === 'uthmani' || script === 'naskh';
  const chooserVisible = !study && !motionChosen;
  // The panel's A+ and Auto-scroll make sense on a flowing page: from turned pages they switch to Scroll.
  const toScroll = () => {
    if (surface === 'pages') changeMushafMotion('scroll');
  };
  const verseKey = () => `${chapter}:${visibleVerse() ?? 1}`;

  const swatches = MUSHAF_PAPER_IDS.map((id) => {
    const paper = id === MATCH_APP_PAPER ? matchAppStyle(j) : MUSHAF_STYLES[id];
    return { id, label: paper.name, page: paper.page, dot: paper.medallion };
  });

  const panel = panelOpen ? (
    <PagePanel
      swatches={swatches}
      selectedSwatchId={paperId}
      onSelectSwatch={(id) => settings.setMushafStyle(id as typeof paperId)}
      onSmaller={() => settings.setFontScale(fontScale - FONT_SCALE_STEP)}
      onLarger={() => {
        settings.setFontScale(fontScale + FONT_SCALE_STEP);
        toScroll();
      }}
      canSmaller={fontScale > FONT_SCALE_MIN}
      canLarger={fontScale < FONT_SCALE_MAX}
      tajweedOn={canTajweed && tajweed}
      onToggleTajweed={() => settings.setTajweed(!tajweed)}
      tajweedAvailable={canTajweed}
      recallOn={recallMode}
      onToggleRecall={() => settings.setRecallMode(!recallMode)}
      autoScroll={autoScroll}
      onCycleAutoScroll={() => {
        const next = NEXT_SPEED[autoScroll];
        if (next !== 'off') toScroll();
        onAutoScroll(next);
      }}
      autoScrollAvailable={!playing}
      onClose={() => setPanelOpen(false)}
      onMore={() => {
        setPanelOpen(false);
        setOptionsOpen(true);
      }}
      onAllSettings={() => {
        setPanelOpen(false);
        router.push('/reader/settings');
      }}
    />
  ) : null;

  const voiceScreen: VoiceScreen = {
    chapter,
    play: () => {
      if (disabled) return listenText.voiceMissedBody;
      if (!playing) play();
      return null;
    },
    pause: () => {
      if (playing) usePlayer.getState().pause();
      return null;
    },
    step: (by, last) => {
      // While reciting, "next ayah" moves the recitation; otherwise it moves the page.
      const player = usePlayer.getState();
      const reciting = playing && player.chapter === chapter && player.verseKey;
      const from = reciting ? Number(player.verseKey!.split(':')[1]) : visibleVerse() ?? 1;
      const to = from + by;
      if (to < 1 || (last !== undefined && to > last)) return listenText.voiceNoStep;
      if (reciting && onFromHere) {
        onFromHere(`${chapter}:${to}`);
        return null;
      }
      router.replace(`/reader/${chapter}?verse=${to}` as never);
      return null;
    },
  };

  const dockProps = {
    motion: (surface === 'scroll' ? 'scroll' : 'pages') as DockMotion,
    onToggleMotion: () => changeMushafMotion(surface === 'scroll' ? 'pages' : 'scroll'),
    motionAvailable: !study,
    wordsAvailable: study,
    wordsOn: showWordMeanings,
    // The gloss under each word, on its own: the show pill above the ayahs looks after transliteration.
    onToggleWords: () => settings.setShowWordMeanings(!showWordMeanings),
    meaningOn: study ? showTranslation : selected !== null,
    onToggleMeaning: () => {
      if (study) settings.setShowTranslation(!showTranslation);
      else if (selected) useAyahSelection.getState().clear();
      else useAyahSelection.getState().select(verseKey());
    },
    playState: (loading ? 'loading' : playing ? 'playing' : 'idle') as 'idle' | 'playing' | 'loading',
    // Each press is recorded before it acts, so a hint on screen is still there to show its tick.
    onPlayPause: recordFirst('reader.listen', play),
    playDisabled: disabled,
    panelOpen,
    onTogglePanel: recordFirst('reader.page', () => {
      void haptics.select();
      setPanelOpen(!panelOpen);
    }),
    onListen: recordFirst('reader.listen', () => router.push('/reader/listen')),
    micAvailable: voiceReady,
    onMic: recordFirst('reader.voice', () => setVoiceOpen(true)),
    revealed,
    onExpand,
    hinted: hinted === null ? null : (HINT_CONTROL[hinted] ?? null),
  } satisfies ReaderDockProps;
  const Dock = swift ? ReaderDockSwift : ReaderDock;
  // What the dock shows, left to right, for pointing a hint at the right slot.
  // On a printed page the mic is on the bar itself: above it, it would cover a line of Quran.
  const slots: DockSlot[] = ['first', 'meaning', 'play', 'panel', 'listen', ...(surface === 'pages' && voiceReady && !swift ? (['mic'] as const) : [])];
  const barWidth = Math.min(width, 520) - 24;
  const micShown = voiceReady && !panelOpen;
  // A recitation that was playing and no longer is: the Learner paused to look at the screen.
  const [wasPlaying, setWasPlaying] = useState(playing);
  const [paused, setPaused] = useState(false);
  if (playing !== wasPlaying) {
    setWasPlaying(playing);
    if (!playing) setPaused(true);
  }
  const quiet = tipsMayStart({ height, study, started: scrolled || paused, screenReader }) && readerQuiet({
    busy,
    chooserVisible,
    optionsOpen,
    voiceOpen,
    panelOpen,
    selected: selected !== null,
    wordOpen,
    revealed,
    loading,
    playing,
    focused,
    // An error card is on screen: a tip would lie over it, or over the ayat beside it.
    ayatShown: ayatShown && !error && !ayatError,
  });
  const eligible = readerEligibleHints({ rail, scrollSurface: surface === 'scroll', voiceReady });
  const ribbonBottom = rail ? bottomInset + 12 : bottomInset + dockHeight + 12;

  return (
    <>
      {/* The first-run chooser is modal: no dock, mic or ribbon under it to catch its taps. */}
      {!study && !chooserVisible && <MeaningRibbon style={{ bottom: ribbonBottom }} onFromHere={onFromHere} />}
      {chooserVisible ? null : rail ? (
        <View pointerEvents={revealed ? 'box-none' : 'none'} style={[styles.rail, { bottom: bottomInset }]}>
          <ReaderRail {...dockProps} tajweedOn={canTajweed && tajweed} onToggleTajweed={() => settings.setTajweed(!tajweed)} />
          {panel && <View style={styles.railPanel}>{panel}</View>}
        </View>
      ) : (
        <View
          testID="reader-dock-wrap"
          // The RN dock folds into a pill that must stay tappable; the SwiftUI one hides outright.
          pointerEvents={revealed || (onExpand && !swift) ? 'box-none' : 'none'}
          onLayout={(e) => {
            const h = Math.ceil(e.nativeEvent.layout.height);
            if (h > 0 && !panelOpen) setDockHeight(h);
          }}
          style={[styles.dock, { bottom: bottomInset }]}
        >
          {error && ayatShown && !panelOpen ? (
            <View style={styles.error}>
              <ErrorCard error={ayatError ?? error} message={ayatError ? copy.errorVerses : copy.errorAudio} onRetry={onRetryAll ?? retry} />
            </View>
          ) : null}
          <Dock {...dockProps} panel={panel} />
        </View>
      )}
      <ReaderTips
        quiet={quiet}
        eligible={eligible}
        dock={{ bottom: bottomInset + (rail ? 0 : dockHeight), barWidth, slots, rail, micShown }}
        headerBottom={headerBottom}
        onHint={setHinted}
      />
      <ReadingOptionsSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        onReciter={() => {
          setOptionsOpen(false);
          router.push('/reader/reciter');
        }}
        dimWhilePlaying={dimWhilePlaying}
        onToggleDim={() => settings.setDimWhilePlaying(!dimWhilePlaying)}
        onAllSettings={() => {
          setOptionsOpen(false);
          router.push('/reader/settings');
        }}
      />
      <MotionChooser
        visible={chooserVisible}
        value={chooserMotion}
        onChange={setChooserMotion}
        onStart={() => changeMushafMotion(chooserMotion)}
      />
      {voiceOpen ? (
        <VoiceCommands screen={voiceScreen} groups={listenText.voiceGroups} onClose={() => setVoiceOpen(false)} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  dock: { position: 'absolute', left: 0, right: 0, zIndex: 5 },
  error: { paddingHorizontal: 12, alignSelf: 'center', width: '100%', maxWidth: 520 },
  rail: { position: 'absolute', top: 0, right: 0, width: 96, zIndex: 5 },
  railPanel: { position: 'absolute', right: 96, bottom: 12, width: 340 },
});
