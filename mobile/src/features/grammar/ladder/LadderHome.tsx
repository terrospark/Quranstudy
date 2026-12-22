import { router } from '../../../navigation/router';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { SentenceLine } from '../RouteSentence';
import { GUEST } from '../routeStore';
import { sentenceAt } from '../sentence';
import { CanRead } from './CanRead';
import { FindStep } from './FindStep';
import { LadderClimb } from './LadderClimb';
import { TodayCard } from './TodayCard';
import { sayNow } from './today';
import { useLadder } from './useLadder';

export const LADDER_ROUTE = '/practice/grammar';

/**
 * The Arabic Ladder on the Learn tab (ADR 0022): today's step, the sentence the Learner can already
 * say, and the ladder itself drawn as one climb from the Ground. Each level opens the whole ladder.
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
      {learnerId && learnerId !== GUEST ? null : (
        <Text
          testID={learnerId ? 'ladder-guest' : 'ladder-no-learner'}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.note, { color: j.soft }]}
        >
          {learnerId ? copy.ladderGuest : copy.ladderNoLearner}
        </Text>
      )}
      {say ? (
        <View testID="ladder-say" style={[styles.say, { borderColor: j.gold }]}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.goldText }]}>
            {copy.ladderSay}
          </Text>
          <SentenceLine waypointId={say} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
            {sentenceAt(say).english}
          </Text>
        </View>
      ) : null}
      <LadderClimb done={done} level={level} onPress={openLadder} />
      <View style={styles.links}>
        <CanRead learnerId={learnerId} done={done} />
        <FindStep learnerId={learnerId} done={done} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12, paddingHorizontal: 20 },
  heading: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  say: { gap: 6, paddingStart: 14, paddingVertical: 4, borderStartWidth: 3, marginVertical: 4 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  english: { fontFamily: font.display, fontSize: 17, lineHeight: 24 },
});
