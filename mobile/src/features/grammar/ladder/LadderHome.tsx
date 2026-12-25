import { useState } from 'react';
import { router } from '../../../navigation/router';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Picture } from '../pictures';
import { SentenceLine } from '../RouteSentence';
import { GUEST } from '../routeStore';
import { sentenceAt } from '../sentence';
import { CanRead } from './CanRead';
import { FindStep } from './FindStep';
import { LadderClimb } from './LadderClimb';
import { StepShelf } from './StepShelf';
import { TodayCard } from './TodayCard';
import { sayNow } from './today';
import { useLadder } from './useLadder';

export const LADDER_ROUTE = '/practice/grammar';

/**
 * The Arabic Ladder on the Learn tab (ADR 0022): today's step, the sentence the Learner can already
 * say, the steps of their level in pictures, and the ladder itself drawn as one climb from the Ground. Each level opens the whole ladder.
 */
export function LadderHome() {
  const j = useJariya();
  const { learnerId, done, plan, level } = useLadder();
  const say = sayNow(done);
  const openLadder = () => {
    void haptics.select();
    router.push(LADDER_ROUTE as never);
  };
  // Someone new who already reads Arabic must find the way past the letters at once; later it is out of the way.
  const fresh = done.length === 0;
  // Once tapped, the answer and its undo stay where the finger was, instead of jumping down the page.
  const [stay, setStay] = useState(false);
  const onTop = fresh || stay;
  const skip = (
    // The key keeps the undo alive when the links move.
    <View key="skip" testID="ladder-skip" style={styles.links}>
      <CanRead learnerId={learnerId} done={done} onSkip={() => setStay(true)} />
      <FindStep learnerId={learnerId} done={done} />
    </View>
  );
  return (
    <View style={styles.stack} testID="ladder-home">
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
        {copy.grammarRouteTitle}
      </Text>
      <TodayCard plan={plan} started={!fresh} />
      {onTop ? skip : null}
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
        <View testID="ladder-say">
          <View style={[styles.bubble, { backgroundColor: j.card, borderColor: j.gold }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.goldText }]}>
              {copy.ladderSay}
            </Text>
            <SentenceLine waypointId={say} />
          </View>
          <View style={styles.tailRow}>
            <View style={styles.tailSlot}>
              <View style={[styles.tail, { backgroundColor: j.card, borderColor: j.gold }]} />
            </View>
          </View>
          <View style={styles.speaker}>
            <Picture name="boy" size={92} hidden />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
              {sentenceAt(say).english}
            </Text>
          </View>
        </View>
      ) : null}
      <StepShelf level={plan.next?.level ?? level} done={done} nextId={plan.next?.id ?? null} />
      <LadderClimb done={done} level={level} onPress={openLadder} />
      {onTop ? null : skip}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingHorizontal: 20 },
  heading: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  bubble: { gap: 6, paddingHorizontal: 16, paddingVertical: 14, borderWidth: 2, borderRadius: 24 },
  // Over the middle of the speaker, on whichever side the row starts.
  tailRow: { flexDirection: 'row' },
  tailSlot: { width: 92, alignItems: 'center' },
  // The bubble's point: a small square turned on its corner, its upper half hidden by the bubble.
  tail: {
    width: 18,
    height: 18,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderBottomRightRadius: 4,
    transform: [{ rotate: '45deg' }],
    marginTop: -10.5,
  },
  speaker: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: -2 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  english: { flex: 1, minWidth: 0, fontFamily: font.display, fontSize: 17, lineHeight: 24 },
});
