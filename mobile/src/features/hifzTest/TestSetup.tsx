import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useChapters, useHifzSummary, useVerses } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useDemoTick } from '../methods/PlanVisuals';
import { HoldToBegin } from '../orbits/HoldToBegin';
import {
  SKY_GUTTER,
  SkyChip,
  SkyPage,
  SkyPanel,
  SkyRangeStepper,
  SkySection,
  useSky,
} from '../orbits/SkyPage';
import type { SkyPalette } from '../orbits/skyPalette';
import { MAX_PASSAGE_AYAT, type PassageRange } from '../recite/recitePassage';
import { quranLtr } from '../../ui/quranDirection';
import { MushafWordText } from '../teacher/MushafAyah';
import { MushafFaceGroup, ROW_HOLD_MS } from '../reader/MushafFace';
import type { HideUnit } from './hifzTest';
import type { RevealMode } from './HifzTestSession';
import { TIMER_STEPS_MS } from './useRevealTimer';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

export type QuizChoice = 'none' | 'nextAyah' | 'fillBlank';

export interface TestChoice {
  range: PassageRange;
  unit: HideUnit;
  reveal: RevealMode;
  timerMs: number;
  quiz: QuizChoice;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

export function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const j = useJariya();
  const step = (d: 1 | -1) => {
    const next = clamp(value + d, min, max);
    if (next !== value) {
      void haptics.select();
      onChange(next);
    }
  };
  return (
    <View style={styles.stepper}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperLabel, { color: j.ink }]}>
        {label}
      </Text>
      <View style={styles.stepperControls}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.decreaseAmount}, ${label}`}
          accessibilityState={{ disabled: value <= min }}
          onPress={() => step(-1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.glyph, { color: value <= min ? j.muted : j.ink }]}>−</Text>
        </Pressable>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.stepperValue, { color: j.ink }]}>
          {value}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${copy.increaseAmount}, ${label}`}
          accessibilityState={{ disabled: value >= max }}
          onPress={() => step(1)}
          style={styles.stepperButton}
        >
          <Text style={[styles.glyph, { color: value >= max ? j.muted : j.ink }]}>+</Text>
        </Pressable>
      </View>
    </View>
  );
}

const FADING_DAYS = 14;

type Mode = 'words' | 'ayat' | 'next' | 'blank';
const MODES: Mode[] = ['words', 'ayat', 'next', 'blank'];
const MODE_LABEL: Record<Mode, () => string> = {
  words: () => copy.hifzTestModeWords,
  ayat: () => copy.hifzTestModeAyat,
  next: () => copy.hifzTestModeNext,
  blank: () => copy.hifzTestModeBlank,
};
const modeOf = (c: { unit: HideUnit; quiz: QuizChoice }): Mode =>
  c.quiz === 'nextAyah' ? 'next' : c.quiz === 'fillBlank' ? 'blank' : c.unit === 'ayah' ? 'ayat' : 'words';

const daysSince = (iso: string | null | undefined, now: Date): number | null => {
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
};

/** Is this word hidden in the preview of `mode`? The first ayah stays open for "What comes next?". */
function veiled(mode: Mode, ayah: number, word: number, words: number): boolean {
  if (mode === 'words') return word % 2 === 1;
  if (mode === 'ayat') return true;
  if (mode === 'next') return ayah > 0;
  return word === Math.floor(words / 2);
}

/**
 * Choose what to test, on the sky page: the passage (suggesting a surah that is fading), a preview of
 * the ayat as they will be veiled, how they are veiled, and how the veil lifts.
 */
export function TestSetup({
  initial,
  reciteReady,
  onBegin,
  onClose,
}: {
  initial: TestChoice;
  reciteReady: boolean;
  onBegin: (c: TestChoice) => void;
  onClose: () => void;
}) {
  const sky = useSky();
  const { width } = useContentDimensions();
  const chapters = useChapters();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const [chapter, setChapter] = useState(initial.range.chapter);
  const [rawFrom, setFrom] = useState(initial.range.from);
  const [rawTo, setTo] = useState(initial.range.to);
  const [mode, setMode] = useState<Mode>(modeOf(initial));
  const [reveal, setReveal] = useState<RevealMode>(initial.reveal);
  const [timerMs, setTimerMs] = useState(initial.timerMs);
  const [picking, setPicking] = useState(false);
  const tick = useDemoTick(true, 900);
  const verses = useVerses(chapter);

  const info = chapters.data?.find((c) => c.id === chapter);
  const surah = info?.nameSimple ?? copy.surahNumber(chapter);
  const count = info?.versesCount ?? Math.max(initial.range.to, initial.range.from, rawTo, rawFrom);
  const from = clamp(rawFrom, 1, count);
  const to = clamp(rawTo, from, Math.min(count, from + MAX_PASSAGE_AYAT - 1));
  const quiz: QuizChoice = mode === 'next' ? 'nextAyah' : mode === 'blank' ? 'fillBlank' : 'none';
  const unit: HideUnit = mode === 'ayat' ? 'ayah' : 'word';
  // Reciting needs the recogniser; a choice it can't keep falls back to tapping.
  const revealShown: RevealMode = reveal === 'recite' && !reciteReady ? 'tap' : reveal;
  const steps = TIMER_STEPS_MS[unit] as readonly number[];
  const timerShown = steps.includes(timerMs) ? timerMs : steps[1];

  const days = daysSince(summary.data?.chapters[chapter]?.lastReviewedAt, new Date());
  const fading = days !== null && days >= FADING_DAYS;
  const revised =
    days === null ? copy.hifzTestNotRevised : days === 0 ? copy.hifzTestRevisedToday : copy.hifzTestLastRevised(days);

  const ayat = (verses.data ?? [])
    .filter((v) => {
      const n = Number(v.verseKey.split(':')[1]);
      return n >= from && n <= to;
    })
    .map((v) => ({
      key: v.verseKey,
      words: (v.words ?? []).filter((w) => w.charType === 'word'),
      end: v.words?.find((w) => w.charType === 'end'),
    }));

  const pickSurah = (id: number, versesCount: number) => {
    void haptics.select();
    setChapter(id);
    setFrom(1);
    setTo(Math.min(MAX_PASSAGE_AYAT, versesCount));
    setPicking(false);
  };

  const begin = () =>
    onBegin({ range: { chapter, from, to }, unit, reveal: revealShown, timerMs: timerShown, quiz });

  const card = (width - SKY_GUTTER * 2 - GRID_GAP) / 2;
  const styles = makeStyles(sky);
  const reveals: RevealMode[] = reciteReady ? ['tap', 'timer', 'recite'] : ['tap', 'timer'];
  const REVEAL_LABEL: Record<RevealMode, string> = {
    tap: copy.hifzTestRevealTap,
    timer: copy.hifzTestRevealTimer,
    recite: copy.hifzTestRevealRecite,
  };

  return (
    <SkyPage
      eyebrow={copy.skyEyebrowTest}
      title={copy.hifzTestTitle}
      onClose={onClose}
      testID="test-setup"
      dock={
        <HoldToBegin
          label={copy.hifzTestBegin}
          hint={copy.orbitsBeginHint}
          onBegin={begin}
          fill={sky.button}
          ink={sky.buttonInk}
          testID="test-begin"
        />
      }
    >
      <SkyPanel sky={sky} style={styles.suggest}>
        <View style={styles.suggestRow}>
          <View
            style={[styles.orb, { backgroundColor: fading ? sky.cool : sky.gold, opacity: fading ? 0.55 : 1 }]}
            accessible={false}
          />
          <View style={styles.suggestText}>
            <Text style={styles.suggestTitle} maxFontSizeMultiplier={MAX_FONT_SCALE} numberOfLines={2}>
              {fading ? copy.hifzTestFading(surah) : surah}
            </Text>
            <Text style={styles.soft} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {revised}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${copy.hifzTestChange}, ${surah}`}
            accessibilityState={{ expanded: picking }}
            onPress={() => setPicking((p) => !p)}
            hitSlop={8}
            style={({ pressed }) => [styles.change, { borderColor: sky.chipEdge, backgroundColor: sky.chip }, pressed && styles.pressed]}
          >
            <Text style={styles.changeText} maxFontSizeMultiplier={MAX_FONT_SCALE}>
              {copy.hifzTestChange}
            </Text>
          </Pressable>
        </View>
        {picking && chapters.data ? (
          <ScrollView style={styles.list} nestedScrollEnabled>
            {chapters.data.map((c) => (
              <Pressable
                key={c.id}
                accessibilityRole="button"
                accessibilityLabel={c.nameSimple}
                accessibilityState={{ selected: c.id === chapter }}
                onPress={() => pickSurah(c.id, c.versesCount)}
                style={({ pressed }) => [styles.listRow, pressed && styles.pressed]}
              >
                <Text style={[styles.listNum, { color: sky.soft }]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                  {c.id}
                </Text>
                <Text
                  style={[styles.listName, { color: c.id === chapter ? sky.ink : sky.soft }]}
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  numberOfLines={1}
                >
                  {c.nameSimple}
                </Text>
                <Text style={styles.listArabic} maxFontSizeMultiplier={1.2} accessible={false}>
                  {c.nameArabic}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
      </SkyPanel>

      <SkySection label={copy.hifzTestPassage} note={copy.hifzTestRange(surah, from, to)} sky={sky} />
      <SkyPanel sky={sky}>
        {ayat.length ? (
          <View style={styles.page} accessible={false} importantForAccessibility="no-hide-descendants">
            <MushafFaceGroup words={ayat.flatMap((a) => (a.end ? [...a.words, a.end] : a.words))} showing={ayat.map((a) => a.key).join()} wait={ROW_HOLD_MS}>
            {ayat.map((a, i) => (
              <View key={a.key} style={styles.ayah}>
                {a.words.map((w, k) =>
                  veiled(mode, i, k, a.words.length) ? (
                    <View
                      key={k}
                      style={[
                        styles.veil,
                        { backgroundColor: sky.chip, borderColor: sky.chipEdge, width: 14 + w.textUthmani.length * 6 },
                      ]}
                    />
                  ) : (
                    <MushafWordText key={k} word={w} size={21} color={sky.ink} maxScale={1.2} />
                  ),
                )}
                {a.end ? <MushafWordText word={a.end} size={21} color={sky.gold} maxScale={1.2} /> : null}
              </View>
            ))}
            </MushafFaceGroup>
          </View>
        ) : (
          <View style={styles.pageEmpty} />
        )}
        <View style={[styles.hairline, { backgroundColor: sky.line }]} />
        <SkyRangeStepper label={copy.hifzTestFrom} value={from} min={1} max={to} onChange={setFrom} sky={sky} />
        <SkyRangeStepper
          label={copy.hifzTestTo}
          value={to}
          min={from}
          max={Math.min(count, from + MAX_PASSAGE_AYAT - 1)}
          onChange={setTo}
          sky={sky}
        />
      </SkyPanel>

      <SkySection label={copy.hifzTestVeilLabel} sky={sky} />
      <View style={styles.grid} accessibilityRole="radiogroup" accessibilityLabel={copy.hifzTestVeilLabel}>
        {MODES.map((m) => {
          const on = m === mode;
          return (
            <Pressable
              key={m}
              accessibilityRole="radio"
              accessibilityLabel={MODE_LABEL[m]()}
              accessibilityState={{ checked: on }}
              onPress={() => {
                void haptics.select();
                setMode(m);
              }}
              style={({ pressed }) => [
                styles.mode,
                { width: card, backgroundColor: sky.panel, borderColor: on ? sky.button : sky.panelEdge },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.stage, { backgroundColor: sky.chip }]}>
                <ModeDemo mode={m} tick={on ? tick : null} sky={sky} />
              </View>
              <Text style={styles.modeTitle} maxFontSizeMultiplier={MAX_FONT_SCALE}>
                {MODE_LABEL[m]()}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {quiz === 'none' ? (
        <>
          <SkySection label={copy.hifzTestVeilLifts} sky={sky} />
          <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={copy.hifzTestVeilLifts}>
            {reveals.map((r) => (
              <SkyChip
                key={r}
                label={REVEAL_LABEL[r]}
                selected={r === revealShown}
                onPress={() => setReveal(r)}
                sky={sky}
              />
            ))}
          </View>
          {revealShown === 'timer' ? (
            <>
              <SkySection label={copy.hifzTestSpeed} sky={sky} />
              <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={copy.hifzTestSpeed}>
                {steps.map((ms) => (
                  <SkyChip
                    key={ms}
                    label={copy.hifzTestSeconds(ms / 1000)}
                    selected={ms === timerShown}
                    onPress={() => setTimerMs(ms)}
                    sky={sky}
                  />
                ))}
              </View>
            </>
          ) : null}
        </>
      ) : null}

      <Text style={[styles.soft, styles.promise]} maxFontSizeMultiplier={MAX_FONT_SCALE}>
        {copy.hifzTestPromise}
      </Text>
    </SkyPage>
  );
}

/** A small moving picture of each way of veiling: lines of words, some hidden. Still when not chosen. */
function ModeDemo({ mode, tick, sky }: { mode: Mode; tick: number | null; sky: SkyPalette }) {
  const step = tick ?? 0;
  const lines = [4, 3];
  return (
    <View style={demoStyles.box}>
      {lines.map((n, line) => (
        <View key={line} style={demoStyles.line}>
          {Array.from({ length: n }, (_, k) => {
            let hidden: boolean;
            if (mode === 'words') hidden = k % 2 === 1 && !(tick !== null && k === (step % n | 1));
            else if (mode === 'ayat') hidden = tick === null || line !== step % 2;
            else if (mode === 'next') hidden = line === 1 && (tick === null || step % 3 !== 2);
            else hidden = k === 1 && (tick === null || step % 3 !== 2);
            return (
              <View
                key={k}
                style={[
                  demoStyles.word,
                  { width: 10 + ((k * 7 + line * 5) % 12), backgroundColor: hidden ? sky.gold : sky.soft },
                  hidden ? demoStyles.hidden : demoStyles.shown,
                ]}
              />
            );
          })}
        </View>
      ))}
    </View>
  );
}

const GRID_GAP = 12;

const demoStyles = StyleSheet.create({
  box: { ...quranLtr, gap: 8, alignItems: 'flex-end' },
  line: { ...quranLtr, flexDirection: 'row-reverse', gap: 5 },
  word: { height: 7, borderRadius: 4 },
  hidden: { opacity: 0.9 },
  shown: { opacity: 0.45 },
});

const makeStyles = (sky: SkyPalette) =>
  StyleSheet.create({
    pressed: { opacity: 0.7 },
    suggest: { marginTop: 18 },
    suggestRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    orb: { width: 28, height: 28, borderRadius: 14 },
    suggestText: { flex: 1, gap: 2 },
    suggestTitle: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22, color: sky.ink },
    soft: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 19, color: sky.soft },
    change: {
      minHeight: 40,
      paddingHorizontal: 14,
      borderRadius: 20,
      borderWidth: StyleSheet.hairlineWidth,
      justifyContent: 'center',
    },
    changeText: { fontFamily: 'Inter-SemiBold', fontSize: 13.5, lineHeight: 18, color: sky.ink },
    list: { maxHeight: 300, marginTop: 10 },
    listRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
    listNum: { width: 28, fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
    listName: { flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
    listArabic: { fontFamily: 'AmiriQuran', fontSize: 18, lineHeight: 30, color: sky.gold },
    page: { gap: 6, paddingVertical: 4 },
    pageEmpty: { height: 96 },
    ayah: { ...quranLtr, flexDirection: 'row-reverse', flexWrap: 'wrap', alignItems: 'center', columnGap: 7, rowGap: 2 },
    veil: { height: 22, borderRadius: 11, borderWidth: StyleSheet.hairlineWidth },
    hairline: { height: StyleSheet.hairlineWidth, marginVertical: 8 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
    mode: { borderRadius: 22, borderWidth: 2, padding: 12, gap: 10 },
    stage: { height: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    modeTitle: { fontFamily: 'Inter-SemiBold', fontSize: 14.5, lineHeight: 20, color: sky.ink },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    promise: { textAlign: 'center', marginTop: 24, paddingHorizontal: 8 },
  });

const styles = StyleSheet.create({
  stack: { gap: 16 },
  card: { padding: 16, gap: 8 },
  range: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  stepperLabel: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 22 },
  stepperControls: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepperButton: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  glyph: { fontFamily: 'Inter-Medium', fontSize: 24, lineHeight: 28 },
  stepperValue: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24, minWidth: 32, textAlign: 'center' },
});
