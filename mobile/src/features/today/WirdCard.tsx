import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useActiveLearnerId, useChapters, useMe, useWird } from '../../api/queries';
import type { WirdPortion, WirdSettings, WirdState } from '../../api/types';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { ShimmerList } from '../../ui/Shimmer';
import { chapterOf } from '../reader/useVerse';
import { portionTitle } from './portionTitle';

const GREETING = 'السَّلَامُ عَلَيْكُمْ';
const NO_WIRD = 'Set up your wird in the Jariya web app for now';
const PASSAGE_ERROR = "Couldn't load today's passage.";
/** From this font scale the ring sits above the text, so the title keeps its width. */
const STACK_AT_SCALE = 1.3;
const RING = 64;
const RING_STROKE = 5;
// Until the passage text is loaded, assume 10 words an ayah read at 40 words a minute.
const WORDS_PER_AYAH = 10;
const WORDS_PER_MINUTE = 40;

export const minutesLabel = (ayat: number) => {
  const m = Math.max(1, Math.ceil((ayat * WORDS_PER_AYAH) / WORDS_PER_MINUTE));
  return `about ${m} ${m === 1 ? 'minute' : 'minutes'}`;
};

/** Where "Continue reading" goes: the first undone ayah, or the portion's surah once all are done. */
export function continuePath(portion: WirdPortion): string {
  const next = portion.keys.find((k) => !portion.done.includes(k));
  if (next) return `/reader/${chapterOf(next)}?verse=${Number(next.split(':')[1])}`;
  return `/reader/${chapterOf(portion.keys[0] ?? portion.from)}`;
}

function ProgressRing({ done, total }: { done: number; total: number }) {
  const j = useJariya();
  const c = RING / 2;
  const r = c - RING_STROKE / 2;
  const circumference = 2 * Math.PI * r;
  const fraction = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${done} of ${total} read`}
      accessibilityValue={{ min: 0, max: total, now: done }}
      style={styles.ring}
    >
      <Svg width={RING} height={RING}>
        <Circle cx={c} cy={c} r={r} fill="none" stroke={j.ringTrack} strokeWidth={RING_STROKE} />
        <Circle
          cx={c}
          cy={c}
          r={r}
          fill="none"
          stroke={j.accent}
          strokeWidth={RING_STROKE}
          strokeLinecap="round"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={circumference * (1 - fraction)}
          transform={`rotate(-90 ${c} ${c})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.ringLabelBox]}>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={[styles.ringLabel, { color: j.ink }]}
        >
          {`${done}/${total}`}
        </Text>
      </View>
    </View>
  );
}

function Label({ text }: { text: string }) {
  const j = useJariya();
  return <Text style={[styles.label, { color: j.soft }]}>{text}</Text>;
}

/** Ring and text side by side, or stacked under large text so the one-line title keeps its room. */
function Progress({ done, total, title, detail }: { done: number; total: number; title: string; detail: string }) {
  const j = useJariya();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_AT_SCALE;
  return (
    <View testID="wird-progress" style={stacked ? styles.stack : styles.row}>
      <ProgressRing done={done} total={total} />
      <View style={styles.texts}>
        <Label text="Today's wird" />
        <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.title, { color: j.ink }]}>
          {title}
        </Text>
        <Text style={[styles.detail, { color: j.soft }]}>{detail}</Text>
      </View>
    </View>
  );
}

function PortionView({ portion }: { portion: WirdPortion }) {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const done = portion.keys.filter((k) => portion.done.includes(k)).length;
  const detail =
    portion.remaining === 0
      ? "Today's wird is done"
      : `${portion.remaining} ayat left · ${minutesLabel(portion.remaining)}`;
  return (
    <>
      <Progress done={done} total={portion.total} title={portionTitle(portion.from, portion.to, chapters)} detail={detail} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Continue reading"
        onPress={() => {
          void haptics.select();
          router.push(continuePath(portion));
        }}
        style={[styles.button, { backgroundColor: j.buttonFill }]}
      >
        <Text style={[styles.buttonText, { color: j.buttonInk }]}>Continue reading →</Text>
      </Pressable>
    </>
  );
}

/** A wird counted in minutes or pages has no passage: show the count. */
function CountView({ state, settings }: { state: WirdState; settings: WirdSettings }) {
  const detail = state.today.completed
    ? "Today's wird is done"
    : `${state.today.amountDone} of ${settings.amount} done`;
  return (
    <Progress
      done={state.today.amountDone}
      total={settings.amount}
      title={`${settings.amount} ${settings.unit} today`}
      detail={detail}
    />
  );
}

/** The greeting and today's wird: the passage, what is left, and a way into the reader. */
export function WirdCard() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const wird = useWird(learnerId);
  const state = wird.data;
  const noLearner = !!me.data && !learnerId;

  const error = wird.error ?? (learnerId ? null : me.error);
  if (error) {
    return <ErrorCard error={error} onRetry={() => void (learnerId ? wird.refetch() : me.refetch())} />;
  }
  if (state?.portionError) {
    return <ErrorCard error={new Error(PASSAGE_ERROR)} onRetry={() => void wird.refetch()} />;
  }
  if (!state && !noLearner) {
    return (
      <View style={styles.pad}>
        <ShimmerList rows={1} rowHeight={196} />
      </View>
    );
  }

  return (
    <Glass testID="wird-card" style={styles.card}>
      <Text style={[styles.greeting, { color: j.ink }]}>{GREETING}</Text>
      {!state?.settings ? (
        <>
          <Label text="Today's wird" />
          <Text style={[styles.detail, { color: j.soft }]}>{NO_WIRD}</Text>
        </>
      ) : state.portion ? (
        <PortionView portion={state.portion} />
      ) : (
        <CountView state={state} settings={state.settings} />
      )}
    </Glass>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: 20 },
  card: { marginHorizontal: 20, padding: 20, gap: 14 },
  greeting: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 18, writingDirection: 'rtl', textAlign: 'right', paddingVertical: 2 },
  label: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stack: { gap: 12 },
  texts: { flexShrink: 1, flexGrow: 1, gap: 4 },
  title: { fontFamily: 'Sora-SemiBold', fontSize: 20 },
  detail: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  ring: { width: RING, height: RING },
  ringLabelBox: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  ringLabel: { fontFamily: 'Inter-SemiBold', fontSize: 13 },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
