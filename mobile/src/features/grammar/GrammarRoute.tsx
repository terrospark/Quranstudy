import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from './grammarNav';
import { CanRead } from './ladder/CanRead';
import { FindStep } from './ladder/FindStep';
import { LadderLevel } from './ladder/LadderLevel';
import { TodayCard } from './ladder/TodayCard';
import { useLadder } from './ladder/useLadder';
import { LEVELS, chapterTally, type LevelId } from './route';
import { RouteSentenceCard } from './RouteSentence';

/**
 * The whole Arabic Ladder (ADR 0015, 0022): today's step, then every level with its rungs. The
 * Learner's own level opens first; any level can be opened. Every rung is always open, and a
 * climbed mark is only the Learner's own note.
 */
export function GrammarRouteScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { learnerId, done, dueAll, plan, level } = useLadder();
  const [open, setOpen] = useState<readonly LevelId[]>([level]);
  const tally = chapterTally(done);
  const toggle = (id: LevelId) => setOpen((now) => (now.includes(id) ? now.filter((l) => l !== id) : [...now, id]));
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
          <TodayCard plan={plan} />
          {learnerId ? null : (
            <Text testID="ladder-no-learner" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
              {copy.ladderNoLearner}
            </Text>
          )}
          <CanRead learnerId={learnerId} done={done} />
          <FindStep learnerId={learnerId} done={done} />
          <RouteSentenceCard next={plan.next} />
          <View style={styles.levels} testID="route-chapters">
            {LEVELS.map((l) => {
              const shown = open.includes(l.id);
              const name = copy.ladderLevel(l.id);
              return (
                <LadderLevel
                  key={l.id}
                  level={l}
                  done={done}
                  due={dueAll}
                  here={l.id === level}
                  open={shown}
                  onPress={() => toggle(l.id)}
                  pressLabel={shown ? copy.ladderHideLevel(name) : copy.ladderShowLevel(name)}
                />
              );
            })}
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.credit, { color: j.soft }]}>
            {copy.grammarRouteCredit}
          </Text>
        </Column>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  credit: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  levels: { gap: 12 },
});
