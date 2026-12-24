import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { localDate } from '../../../api/dates';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { router } from '../../../navigation/router';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { ActionButton } from '../../../ui/primitives/ActionButton';
import { Card } from '../../../ui/primitives/Card';
import { quranLtr } from '../../../ui/quranDirection';
import type { SavedRound } from './todayStore';
import { MushafFaceGroup } from '../../reader/MushafFace';
import { MushafWordText } from '../../teacher/MushafAyah';
import { useRoundVerses, type TodayRound } from './useTodayRound';

/** Ayat and page fonts fetched before Play is tapped; the round fetches the rest. */
const AHEAD = 3;

const ahead = (round: SavedRound | undefined) => (round && !round.finished ? round.words.filter((w) => !round.answers[w.lemma]).slice(0, AHEAD) : []);

/**
 * The one large button of Words. The round is dealt and its first words fetched here, so the first
 * card opens at once. The button works while they are still coming: the round shows its own waiting.
 */
export function PlayToday({ today }: { today: TodayRound }) {
  const j = useJariya();
  const { round, more, phase, dealAgain } = today;
  const first = useMemo(() => ahead(round), [round]);
  const verses = useRoundVerses(first);
  // On tiles of their own: side by side they are two words, never a phrase.
  const shown = first.slice(0, 2);
  const words = shown.map(verses.wordOf);

  const over = !!round?.finished;
  // Finished yesterday, on a page left open overnight, is a new day's first round.
  const finished = over && round.day >= localDate();
  const nothing = phase === 'none' || (over && !more);
  const started = !!round && !over && (round.step > 0 || Object.keys(round.answers).length > 0);
  const label = finished ? copy.todayMore : started ? copy.todayContinue : copy.todayPlay;

  return (
    <Card style={styles.card} testID="words-today">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {finished ? copy.todayEnd : copy.todayTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>{nothing ? copy.todayNone : copy.todayPlaySub}</Text>
      {shown.length ? (
        <MushafFaceGroup words={words.flatMap((w) => w ?? [])} showing="ahead">
          <View testID="words-ahead" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.tiles, quranLtr]}>
            {shown.map((s, i) => {
              const w = words[i];
              return (
                <View key={s.lemma} style={[styles.tile, { backgroundColor: j.tintFill }]}>
                  {w ? <MushafWordText word={w} size={32} color={j.ink} accessibilityLabel={null} /> : null}
                </View>
              );
            })}
          </View>
        </MushafFaceGroup>
      ) : null}
      {nothing ? null : (
        <ActionButton
          label={label}
          variant="filled"
          onPress={() => {
            void haptics.select();
            if (over) dealAgain();
            router.push('/practice/today' as never);
          }}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  // Right to left in every language, as the words stand in the Mushaf.
  tiles: { flexDirection: 'row-reverse', gap: 10 },
  tile: { flex: 1, minHeight: 88, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 24, lineHeight: 31 },
  body: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
});
