import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import type { GrammarItem } from '../../api/grammar';
import { useVerseByKey } from '../../api/queries';
import type { Word } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useLanguageCode } from '../../i18n/store';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { MushafAyah, type WordFrame } from '../teacher/MushafAyah';
import { CompareItems } from './CompareItems';
import { QuranCard } from './ItemBody';
import { onMushaf } from './MushafItem';
import { stopLocation, stopText, type Stop } from './stops';
import { usePinned, useVisits } from './visitStore';

/** A tap that misses this many times offers "Show me". */
const SHOW_ME_AFTER = 2;

type Beat = 'find' | 'see' | 'compare';

interface Props {
  stop: Stop;
  learnerId: string | null;
  /** The bank catalog, for a reviewed Stop's Compare questions. Absent → no Compare. */
  catalog?: readonly GrammarItem[];
  onDone: () => void;
  doneLabel: string;
  /** Called once when the Learner taps the right word (not on "Show me"). */
  onFound?: () => void;
}

/**
 * A Visit to one Stop (ADR 0012). Find: the Malam asks about the meaning and the Learner taps the
 * word in the real ayah. See: the word is lit, the word it leans on framed, and only then is the
 * idea named — felt first, named second. Compare: a reviewed Stop asks its curated questions.
 * A draft Stop is never graded and says so. Nothing in a Visit blocks: "Show me" is always there
 * after two misses, and a miss is never counted.
 */
export function Visit({ stop, learnerId, catalog, onDone, doneLabel, onFound }: Props) {
  const j = useJariya();
  const { reduceMotion } = useA11y();
  const lang = useLanguageCode();
  const verse = useVerseByKey(stop.verseKey);
  const [beat, setBeat] = useState<Beat>('find');
  const [missed, setMissed] = useState<number[]>([]);
  const pinned = usePinned(learnerId);
  const togglePin = useVisits((s) => s.togglePin);
  const { text, fallback } = stopText(stop, lang);

  const items = useMemo(
    () =>
      stop.graded && catalog
        ? stop.itemIds
            .map((id) => catalog.find((i) => i.id === id))
            .filter((i): i is GrammarItem => i !== undefined && onMushaf(i))
        : [],
    [stop, catalog],
  );

  const frames = useMemo(() => {
    const out: Record<string, WordFrame> = {};
    if (beat === 'find') for (const p of missed) out[stopLocation(stop, p)] = 'missed';
    else for (const p of stop.partner ?? []) out[stopLocation(stop, p)] = 'partner';
    return out;
  }, [beat, missed, stop]);

  const marked = beat === 'find' ? [] : stop.answer.map((p) => stopLocation(stop, p));

  const tap = (w: Word) => {
    if (beat !== 'find') return;
    if (stop.answer.includes(w.position)) {
      void haptics.success();
      onFound?.();
      setBeat('see');
    } else if (!missed.includes(w.position)) {
      void haptics.tick();
      setMissed([...missed, w.position]);
    }
  };

  // A miss teaches too: the word tapped is named by its Quran Foundation meaning.
  const lastMiss = missed[missed.length - 1];
  const lastMissGloss =
    lastMiss === undefined
      ? undefined
      : verse.data?.words.find((w) => w.position === lastMiss && w.charType !== 'end')?.translation?.text?.trim();

  const showMe = () => setBeat('see');
  const kept = pinned.includes(stop.id);
  const enter = reduceMotion ? undefined : FadeIn.duration(320);

  return (
    <View style={styles.wrap} testID={`visit-${stop.id}`}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.question, { color: j.ink }]} accessibilityRole="header">
        {text.question}
      </Text>
      {fallback ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
          {lang === 'ha' ? copy.visitHausaComing : copy.shownInEnglish}
        </Text>
      ) : null}

      <QuranCard caption={stop.verseKey}>
        {verse.data ? (
          <View testID={`visit-ayah-${stop.verseKey}`}>
            <MushafAyah
              verse={verse.data}
              marked={marked}
              frames={frames}
              dimOthers={beat !== 'find'}
              size={30}
              // While finding, the meanings are the clue only by sight, never read out.
              speakGloss={beat !== 'find'}
              onWordPress={beat === 'find' ? tap : undefined}
            />
          </View>
        ) : (
          <View style={styles.wait}>
            {verse.isError ? (
              <Pressable accessibilityRole="button" onPress={() => void verse.refetch()} style={styles.retry}>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                  {copy.grammarAyahError}
                </Text>
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
                  {copy.grammarRetry}
                </Text>
              </Pressable>
            ) : (
              <ActivityIndicator accessibilityLabel={copy.grammarAyahLoading} color={j.accent} />
            )}
          </View>
        )}
      </QuranCard>

      {beat === 'find' ? (
        <View style={styles.after}>
          {missed.length > 0 ? (
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.small, { color: j.soft }]}
              accessibilityLiveRegion="polite"
              testID="visit-missed"
            >
              {lastMissGloss ? `${copy.visitThatMeans} “${lastMissGloss}”. ` : ''}
              {copy.teacherTryAnother}
            </Text>
          ) : null}
          {missed.length >= SHOW_ME_AFTER || verse.isError ? (
            <Pressable onPress={showMe} accessibilityRole="button" style={styles.ghost} testID="visit-show-me">
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
                {copy.visitShowMe}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {beat === 'see' ? (
        <Animated.View entering={enter} style={styles.after} accessibilityLiveRegion="polite">
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.light, { color: j.ink }]}>
            {text.light}
          </Text>
          <View style={[styles.label, { borderColor: j.outline, backgroundColor: j.card }]} testID="visit-label">
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>
              {text.name}
            </Text>
            <View style={styles.termRow}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.term, { color: j.soft }]}>
                {text.term}
              </Text>
              <Text
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                style={[styles.termAr, { color: j.soft }]}
                accessibilityLanguage="ar"
              >
                {stop.termAr}
              </Text>
            </View>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rule, { color: j.ink }]}>
              {text.rule}
            </Text>
            {!stop.graded ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]} testID="visit-draft">
                {copy.visitDraft}
              </Text>
            ) : null}
            {learnerId ? (
              <Pressable
                onPress={() => {
                  void haptics.select();
                  togglePin(learnerId, stop.id);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected: kept }}
                style={styles.ghost}
                testID="visit-keep"
              >
                <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.link, { color: j.accent }]}>
                  {kept ? copy.visitKept : copy.visitKeep}
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Pressable
            style={[styles.primary, { backgroundColor: j.buttonFill }]}
            onPress={() => (items.length > 0 ? setBeat('compare') : onDone())}
            accessibilityRole="button"
            testID="visit-next"
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryText, { color: j.buttonInk }]}>
              {items.length > 0 ? copy.visitCompare : doneLabel}
            </Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {beat === 'compare' ? (
        <Animated.View entering={enter}>
          <CompareItems items={items} learnerId={learnerId} onDone={onDone} doneLabel={doneLabel} />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  question: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 26 },
  small: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  link: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 21 },
  wait: { minHeight: 72, alignItems: 'center', justifyContent: 'center' },
  retry: { alignItems: 'center', gap: 6, paddingVertical: 8, minHeight: 44 },
  after: { gap: 12 },
  ghost: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  light: { fontFamily: font.ui, fontSize: 16, lineHeight: 24 },
  label: { borderWidth: 1, borderRadius: 14, padding: 16, gap: 8 },
  name: { fontFamily: font.uiSemiBold, fontSize: 18, lineHeight: 25 },
  termRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 10 },
  term: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  // Not Quran text: the grammar term in the plain Arabic UI font.
  termAr: { fontFamily: 'NotoKufiArabic-Regular', fontSize: 16, lineHeight: arabicLineHeight(16), writingDirection: 'rtl' },
  rule: { fontFamily: font.ui, fontSize: 16, lineHeight: 24 },
  primary: { borderRadius: 14, paddingVertical: 14, alignItems: 'center', minHeight: 48, justifyContent: 'center' },
  primaryText: { fontFamily: font.uiSemiBold, fontSize: 16 },
});
