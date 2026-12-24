import { useEffect, useState, type ReactNode } from 'react';
import { router } from '../../../navigation/router';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { GUEST } from '../routeStore';
import { preloadOutlines } from '../wordShape';
import { CanRead } from './CanRead';
import { FindStep } from './FindStep';
import { LadderClimb } from './LadderClimb';
import { TodayCard } from './TodayCard';
import { sayNow } from './today';
import { useLadder } from './useLadder';

export const LADDER_ROUTE = '/practice/grammar';

/**
 * The head of the Learn tab (ADR 0022, 0032): today's step, whatever doors the tab puts right after
 * it, then the ladder in one short card. Each level opens the whole ladder.
 */
export function LadderHome({ doors }: { doors?: ReactNode }) {
  const j = useJariya();
  const { learnerId, done, plan, level } = useLadder();
  const say = sayNow(done);
  // Read while the tab is looked at, so the first taught word of a lesson is already there.
  useEffect(preloadOutlines, []);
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
      {doors}
      <LadderClimb done={done} level={level} say={say} onPress={openLadder} />
      {onTop ? null : skip}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingHorizontal: 20 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  links: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20 },
});
