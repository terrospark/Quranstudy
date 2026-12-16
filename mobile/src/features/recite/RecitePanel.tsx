import { router } from '../../navigation/router';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { useMushafStyle } from '../reader/mushafStyles';
import { useReaderSettings } from '../reader/readerSettings';
import { RubStar } from './controls/RubStar';
import { PageThumbnail } from './page/PageThumbnail';
import { ReciteThread } from './page/ReciteThread';
import { useReciteChoice } from './reciteChoice';
import { countMarks } from './reciteMarks';
import { recitedTodayFor, useRecitedToday } from './recitedToday';
import { recitedWords } from './recitedWords';
import type { RecitePassage } from './useRecitePassage';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

export const RECITE_ROUTE = '/recite';
export const RECITE_SURAH_ROUTE = '/recite-surah';
const openRecite = () => router.push(RECITE_ROUTE as never);
const openSurahs = () => router.push(RECITE_SURAH_ROUTE as never);

export interface RecitePanelTones {
  card: string;
  outline: string;
  ink: string;
  soft: string;
  gold: string;
}

const THUMB_WIDTH = 104;
const STAR_GLYPH = 24;

/**
 * "Recite from memory" on the Memorize tab: the passage (with Change, which opens the surah sheet), a still
 * picture of its page, and a starred Recite button that opens the recitation screen. Nothing listens here and nothing moves: the session starts only on that screen.
 * Once recited today, the panel shows today's thread and one line of what happened.
 */
export const RecitePanel = memo(function RecitePanel({ passage, tones }: { passage: RecitePassage; tones: RecitePanelTones }) {
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const last = useRecitedToday((s) => s.last);
  const today = recitedTodayFor(last, passage);
  const words = useMemo(() => recitedWords(passage, today), [passage, today]);
  const { width: winW } = useContentDimensions();
  const threadWidth = Math.max(160, Math.min(winW, 600) - 40 - 32);
  const page = passage.ayat[0]?.words[0]?.page ?? 1;
  const summary = useMemo(() => {
    if (!today) return null;
    const c = countMarks(today.marks);
    return c.pause + c.slip + c.peek + c.saidForYou === 0 ? copy.reciteDoneClean : copy.reciteDoneCounts(c.pause, c.slip, c.peek, c.saidForYou);
  }, [today]);
  const chosen = useReciteChoice((s) => s.chapter) !== null;

  return (
    <Card style={[styles.card, { backgroundColor: tones.card, borderColor: tones.outline }]} testID="recite-panel">
      <View style={styles.row}>
        <View style={styles.text}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: tones.ink }]} accessibilityRole="header">
            {copy.recitePanelTitle}
          </Text>
          <View style={styles.placeRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.place, { color: tones.gold }]}>
              {copy.recitePanelPlace(passage.surahName, passage.from, passage.to, page)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${copy.chooseSurah}, ${passage.surahName}`}
              onPress={openSurahs}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              style={({ pressed }) => [styles.change, { borderColor: tones.outline, opacity: pressed ? 0.7 : 1 }]}
              testID="recite-change-surah"
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.changeText, { color: tones.ink }]}>
                {copy.hifzTestChange}
              </Text>
            </Pressable>
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: tones.soft }]}>
            {today
              ? copy.reciteRecitedToday
              : chosen
                ? copy.recitePanelBodyChosen(passage.ayat.length)
                : copy.recitePanelBody(passage.ayat.length)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.reciteOpenPage}
            onPress={openRecite}
            style={({ pressed }) => [
              styles.begin,
              { borderColor: tones.gold, transform: [{ scale: pressed ? 0.97 : 1 }], opacity: pressed ? 0.85 : 1 },
            ]}
            testID="recite-open"
          >
            <RubStar size={STAR_GLYPH} color={tones.gold} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.beginText, { color: tones.ink }]}>
              {today ? copy.reciteAgain : copy.reciteBegin}
            </Text>
          </Pressable>
        </View>
        <Pressable onPress={openRecite} accessible={false} style={styles.thumb}>
          <PageThumbnail passage={passage} words={words} style={style} width={THUMB_WIDTH} />
        </Pressable>
      </View>
      {today ? (
        <View style={styles.today}>
          <ReciteThread words={words} marks={today.marks} width={threadWidth} rule={tones.soft} accent={tones.gold} ink={tones.ink} drawIn={false} reduced />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.summary, { color: tones.soft }]}>
            {summary}
          </Text>
        </View>
      ) : null}
    </Card>
  );
});

/**
 * The panel when its passage would not load. A surah the learner chose must not trap it there: alongside
 * Retry, they can go back to Jariya's suggestion.
 */
export function RecitePanelError({ onRetry }: { onRetry: () => void }) {
  const chosen = useReciteChoice((s) => s.chapter) !== null;
  const choose = useReciteChoice((s) => s.choose);
  return (
    <View>
      <ErrorCard error={new Error(copy.errorMemorize)} onRetry={onRetry} message={copy.errorMemorize} />
      {chosen ? (
        <View style={styles.reset}>
          <ActionButton label={copy.reciteSuggested} variant="tinted" onPress={() => choose(null)} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  reset: { marginHorizontal: 20, marginTop: 10, alignItems: 'center' },
  card: { marginHorizontal: 20, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: 14 },
  text: { flex: 1, gap: 6 },
  title: { fontSize: 19, fontWeight: '600' },
  placeRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  place: { fontSize: 14, flexShrink: 1 },
  change: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 28,
    justifyContent: 'center',
  },
  changeText: { fontSize: 13, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  begin: {
    marginTop: 6,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 48,
    paddingStart: 12,
    paddingEnd: 18,
    borderRadius: 24,
    borderWidth: 1.5,
  },
  beginText: { fontSize: 16, fontWeight: '600' },
  thumb: { alignSelf: 'flex-start' },
  today: { marginTop: 12, gap: 6 },
  summary: { fontSize: 14, lineHeight: 20 },
});
