import { router } from 'expo-router';
import { memo, useCallback, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { useMushafStyle } from '../reader/mushafStyles';
import { useReaderSettings } from '../reader/readerSettings';
import { RubStar } from './controls/RubStar';
import { PageThumbnail } from './page/PageThumbnail';
import { ReciteThread } from './page/ReciteThread';
import { countMarks } from './reciteMarks';
import { recitedTodayFor, useRecitedToday } from './recitedToday';
import { recitedWords } from './recitedWords';
import type { RecitePassage } from './useRecitePassage';
import { useContentDimensions } from '../../ui/primitives/contentWidth';

export const RECITE_ROUTE = '/recite';
const openRecite = () => router.push(RECITE_ROUTE as never);

export interface RecitePanelTones {
  card: string;
  outline: string;
  ink: string;
  soft: string;
  gold: string;
}

const THUMB_WIDTH = 104;
const STAR = 52;

/**
 * "Recite from memory" on the Memorize tab: the passage, a still picture of its page, and a star that opens
 * the recitation screen. Nothing listens here and nothing moves: the session starts only on that screen.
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
  const onOpen = useCallback(openRecite, []);

  return (
    <Card style={[styles.card, { backgroundColor: tones.card, borderColor: tones.outline }]} testID="recite-panel">
      <View style={styles.row}>
        <View style={styles.text}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: tones.ink }]} accessibilityRole="header">
            {copy.recitePanelTitle}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.place, { color: tones.gold }]}>
            {copy.recitePanelPlace(passage.surahName, passage.from, passage.to, page)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: tones.soft }]}>
            {today ? copy.reciteRecitedToday : copy.recitePanelBody(passage.ayat.length)}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.reciteOpenPage}
            onPress={onOpen}
            hitSlop={8}
            style={({ pressed }) => [styles.star, { borderColor: tones.gold, opacity: pressed ? 0.7 : 1 }]}
            testID="recite-open"
          >
            <RubStar size={STAR - 18} color={tones.gold} />
          </Pressable>
        </View>
        <Pressable onPress={onOpen} accessible={false} style={styles.thumb}>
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

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: 14 },
  text: { flex: 1, gap: 6 },
  title: { fontSize: 19, fontWeight: '600' },
  place: { fontSize: 14 },
  body: { fontSize: 15, lineHeight: 21 },
  star: {
    marginTop: 6,
    width: STAR,
    height: STAR,
    borderRadius: STAR / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: { alignSelf: 'flex-start' },
  today: { marginTop: 12, gap: 6 },
  summary: { fontSize: 14, lineHeight: 20 },
});
