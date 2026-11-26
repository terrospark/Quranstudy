import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { usePracticeLessons } from './usePracticeLessons';

const SESSION_CAP = 10;

/**
 * Ticket 01: Single primary "Today's Practice" hero card at the top of Practice.
 * When FSRS reviews are due, caps the visible batch at 10 items (~2 min) and offers a secondary
 * link to the next lesson. When 0 are due, promotes the Next Quranic Arabic Lesson as primary.
 */
export function TodaysPracticeHero() {
  const j = useJariya();
  const v = usePracticeLessons();

  if (v.loading || (!v.nextLesson && v.dueCount <= 0)) return null;

  const batch = Math.min(SESSION_CAP, v.dueCount);
  const reviewing = v.dueCount > 0;

  if (reviewing) {
    return (
      <View style={styles.wrap}>
        <Card style={[styles.card, { borderColor: j.accent, borderWidth: 1.5 }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.accent }]}>
            {"TODAY'S PRACTICE · ~2 MIN"}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {`Strengthen ${batch} due ${batch === 1 ? 'item' : 'items'}`}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
            {v.dueCount > SESSION_CAP
              ? `${v.dueCount} total in your FSRS queue · capped at ${SESSION_CAP} for a calm session`
              : 'Words and grammar ready for spaced repetition'}
          </Text>
          <ActionButton
            label={`Review ${batch} due · ~2 min`}
            variant="filled"
            tone="teal"
            onPress={() => router.push('/practice/length?mode=review')}
          />
          {v.nextLesson ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push(`/practice/lesson?id=${encodeURIComponent(v.nextLesson!.id)}`)}
              style={styles.secondaryLink}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.secondaryText, { color: j.accent }]}>
                {`Or start next lesson: ${v.nextLesson.title} (${v.nextLesson.estimatedMinutes} min)`}
              </Text>
              <Icon name="chevron" color={j.accent} size={15} />
            </Pressable>
          ) : null}
        </Card>
      </View>
    );
  }

  return (
    <View style={styles.wrap}>
      <Card style={[styles.card, { borderColor: j.accent, borderWidth: 1.5 }]}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.accent }]}>
          {v.allComplete
            ? `CURRICULUM COMPLETE · ${v.completedCount}/${v.totalCount}`
            : `TODAY'S PRACTICE · ${v.nextLesson!.estimatedMinutes} MIN`}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
          {v.nextLesson!.title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sub, { color: j.soft }]}>
          {v.nextLesson!.subtitle}
        </Text>
        <ActionButton
          label={`Start lesson · ${v.nextLesson!.estimatedMinutes} min`}
          variant="filled"
          tone="teal"
          onPress={() => router.push(`/practice/lesson?id=${encodeURIComponent(v.nextLesson!.id)}`)}
        />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 20 },
  card: { padding: 18, gap: 10 },
  eyebrow: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.5, textTransform: 'uppercase' },
  title: { fontFamily: 'Fraunces-SemiBold', fontSize: 20 },
  sub: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  secondaryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  secondaryText: { fontFamily: 'Inter-SemiBold', fontSize: 13, flex: 1 },
});
