import { router } from '../../../navigation/router';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Card } from '../../../ui/primitives/Card';
import { LEVELS } from '../route';
import { SentenceLine } from '../RouteSentence';
import { sentenceAt } from '../sentence';
import { CanRead } from './CanRead';
import { FindStep } from './FindStep';
import { LadderLevel } from './LadderLevel';
import { TodayCard } from './TodayCard';
import { sayNow } from './today';
import { useLadder } from './useLadder';

export const LADDER_ROUTE = '/practice/grammar';

/**
 * The Arabic Ladder on the Learn tab (ADR 0022): today's step, the four levels with how far up
 * each the Learner is, and the sentence they can already say. Each level opens the whole ladder.
 */
export function LadderHome() {
  const j = useJariya();
  const { learnerId, done, plan, level } = useLadder();
  const say = sayNow(done);
  const openLadder = () => {
    void haptics.select();
    router.push(LADDER_ROUTE as never);
  };
  return (
    <View style={styles.stack} testID="ladder-home">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
        {copy.grammarRouteTitle}
      </Text>
      <TodayCard plan={plan} />
      {learnerId ? null : (
        <Text testID="ladder-no-learner" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
          {copy.ladderNoLearner}
        </Text>
      )}
      <CanRead learnerId={learnerId} done={done} />
      <FindStep learnerId={learnerId} done={done} />
      {say ? (
        <Card style={styles.say} testID="ladder-say">
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.soft }]}>
            {copy.ladderSay}
          </Text>
          <SentenceLine waypointId={say} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
            {sentenceAt(say).english}
          </Text>
        </Card>
      ) : null}
      {LEVELS.map((l) => (
        <LadderLevel key={l.id} level={l} done={done} here={l.id === level} open={false} onPress={openLadder} pressLabel={copy.ladderWhole} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, paddingHorizontal: 20 },
  heading: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  say: { padding: 16, gap: 8, borderRadius: 24 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  english: { fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
});
