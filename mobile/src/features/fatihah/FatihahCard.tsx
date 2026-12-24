import { Pressable, StyleSheet, View } from 'react-native';
import { useFatihahJourney, useTeacherFeed } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { router } from '../../navigation/router';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { ayahOfKey, surahName, surahUnderWay } from './prayerSurahs';

export const FATIHAH_ROUTE = '/practice/fatihah';

/**
 * Al-Fātiḥah on the Learn tab (ADR 0032): where the Learner is, in one line, and the way to the page
 * itself. It never waits: with no journey (a guest, loading, offline) it says what the page is for.
 */
export function FatihahCard({ learnerId }: { learnerId: string | null }) {
  const j = useJariya();
  const journey = useFatihahJourney(learnerId).data;
  const slate = Boolean(useTeacherFeed(learnerId).data?.slate);

  const done = journey?.ayahs.filter((a) => a.state === 'done').length ?? 0;
  const prayer = journey?.current === null && journey.surahs?.length ? journey.surahs : null;
  const begun = prayer ? surahUnderWay(prayer) : null;
  const title = prayer ? copy.prayerTitle : copy.learnFatihahTitle;
  const line = begun?.current
    ? copy.prayerNextLesson(surahName(begun.chapter), ayahOfKey(begun.current))
    : prayer
      ? copy.prayerOpen
      : journey
        ? copy.fatihahKnots(done)
        : copy.fatihahPageHint;

  return (
    <Pressable
      testID="fatihah-card"
      accessibilityRole="button"
      accessibilityLabel={[title, line, slate ? copy.teacherSlateInvite : null].filter(Boolean).join('. ')}
      onPress={() => {
        void haptics.select();
        router.push(FATIHAH_ROUTE as never);
      }}
      style={({ pressed }) => [styles.press, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.words}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {title}
          </Text>
          {journey && !prayer ? (
            <View style={styles.beads} testID="fatihah-beads">
              {journey.ayahs.map((a) => (
                <View
                  key={a.verseKey}
                  style={[
                    styles.bead,
                    a.state === 'done'
                      ? { backgroundColor: j.gold, borderColor: j.gold }
                      : { borderColor: a.state === 'current' ? j.gold : j.outline },
                  ]}
                />
              ))}
            </View>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.soft }]}>
            {line}
          </Text>
          {slate ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.slate, { color: j.goldText }]}>
              {copy.teacherSlateInvite}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron" color={j.accent} size={18} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  press: { marginHorizontal: 20 },
  pressed: { opacity: 0.8 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 18, borderRadius: 24 },
  words: { flex: 1, minWidth: 0, gap: 6 },
  title: { fontFamily: font.display, fontSize: 20, lineHeight: 26 },
  beads: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
  bead: { width: 14, height: 14, borderRadius: 7, borderWidth: 2 },
  line: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  slate: { fontFamily: font.uiSemiBold, fontSize: 14, lineHeight: 20 },
});
