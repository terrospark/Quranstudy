import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from './GrammarHome';
import { ROUTE, chapterTally, openChapter, waypointLabel, type Waypoint } from './route';
import { useDone } from './routeStore';

/**
 * The Madinah Route, Book 1 (ADR 0015): the course's chapters in order. Every chapter is always
 * open; a done mark is only the Learner's own note.
 */
export function GrammarRouteScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId() ?? null;
  const done = useDone(learnerId);
  const tally = chapterTally(done);
  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="grammar-route">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {copy.grammarRouteTitle}
          </Text>
          <Text testID="route-tally" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.ink }]}>
            {copy.grammarRouteFound(tally.done, tally.total)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
            {copy.grammarRouteCredit}
          </Text>
          <Card style={styles.card}>
            {ROUTE.map((w, i) => (
              <ChapterRow key={w.id} waypoint={w} done={done.includes(w.id)} first={i === 0} />
            ))}
          </Card>
        </Column>
      </ScrollView>
    </View>
  );
}

/** A done / not-done mark that differs in shape, not only colour. */
function Mark({ done }: { done: boolean }) {
  const j = useJariya();
  return done ? (
    <View style={[styles.mark, { backgroundColor: j.accent, borderColor: j.accent }]}>
      <Icon name="check" color={j.bg} size={14} />
    </View>
  ) : (
    <View style={[styles.mark, { borderColor: j.soft }]} />
  );
}

function ChapterRow({ waypoint, done, first }: { waypoint: Waypoint; done: boolean; first: boolean }) {
  const j = useJariya();
  const label = copy.grammarRouteLesson(waypointLabel(waypoint));
  return (
    <Pressable
      testID={`route-${waypoint.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${waypoint.point}, ${done ? copy.grammarRouteFoundMark : copy.grammarRouteNotFound}`}
      onPress={() => openChapter(waypoint)}
      style={({ pressed }) => [
        styles.row,
        !first && { borderTopColor: j.cardBorder, borderTopWidth: StyleSheet.hairlineWidth },
        pressed && styles.pressed,
      ]}
    >
      <Mark done={done} />
      <View style={styles.grow}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lesson, { color: j.soft }]}>
          {label}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.point, { color: j.ink }]}>
          {waypoint.point}
        </Text>
      </View>
      <Icon name="chevron" color={j.soft} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  credit: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  card: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 24 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  lesson: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  point: { fontFamily: font.display, fontSize: 16, lineHeight: 22 },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
