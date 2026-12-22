import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useVerseByKey } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { translationForDisplay } from '../reader/VerseTile';
import { lessonCheckpointKey } from '../teacher/journeyRoute';
import { useLessonProgress } from '../teacher/lessonProgress';
import { MushafAyah } from '../teacher/MushafAyah';
import { stateText } from './AyahKnots';
import type { DyeState } from './dyedPage';
import { ayahOfKey, chapterOf } from './prayerSurahs';

interface Props {
  learnerId: string;
  verseKey: string;
  state: DyeState;
  /** How many ayat the surah has. */
  total: number;
}

/** The ayah chosen on the thread: its words from the Mushaf, and the way into its lesson. */
export function DipCard({ learnerId, verseKey, state, total }: Props) {
  const j = useJariya();
  const verse = useVerseByKey(verseKey);
  const started = useLessonProgress((s) => Boolean(s.checkpoints[lessonCheckpointKey(learnerId, verseKey)]));
  const fatihah = chapterOf(verseKey) === 1;
  // Footnote markers such as `<sup foot_note=1>1</sup>` are left out, as the reader does.
  const translation = translationForDisplay(verse.data?.translations?.[0]?.text ?? '').trim() || null;
  const open = () => {
    void haptics.select();
    router.push(`/practice/teacher-session?verseKey=${verseKey}` as never);
  };
  return (
    <Card style={styles.card} testID="dip-card">
      <View style={styles.head}>
        <Text style={[styles.title, { color: j.ink }]}>
          {fatihah ? copy.fatihahAyahOf(ayahOfKey(verseKey)) : copy.prayerAyahOf(ayahOfKey(verseKey), total)}
        </Text>
        <Text style={[styles.state, { color: state === 'current' ? j.accent : j.soft }]}>
          {stateText(state, fatihah)}
        </Text>
      </View>
      {verse.data ? (
        <MushafAyah verse={verse.data} size={26} />
      ) : verse.isError ? (
        <Text style={[styles.body, { color: j.soft }]}>{copy.fatihahPageUnavailable}</Text>
      ) : (
        <ActivityIndicator color={j.accent} />
      )}
      {/* The meaning of the whole ayah is shown once it is understood, never before the lesson. */}
      {state === 'done' && translation ? (
        <Text style={[styles.body, { color: j.soft }]} testID="dip-translation">{translation}</Text>
      ) : null}
      {state === 'current' ? (
        <ActionButton label={started ? copy.fatihahContinue : copy.fatihahSit} variant="filled" onPress={open} />
      ) : state === 'done' ? (
        <ActionButton label={copy.fatihahRevisit} variant="tinted" onPress={open} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 18, gap: 12 },
  head: { gap: 2 },
  title: { fontFamily: font.display, fontSize: 21, lineHeight: 27 },
  state: { fontFamily: font.uiMedium, fontSize: 14, lineHeight: 19 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
});
