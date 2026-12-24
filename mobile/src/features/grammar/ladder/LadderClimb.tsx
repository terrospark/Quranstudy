import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { Picture } from '../pictures';
import { SentenceLine } from '../RouteSentence';
import { sentenceAt } from '../sentence';
import { StarStage } from '../StarStage';
import { levelPicture } from './levelPicture';
import { LEVELS, levelRungs, type Level, type LevelId } from '../route';

const NODE = 20;

/**
 * The Arabic Ladder in one short card on the Learn tab (ADR 0032): the four levels side by side on
 * one rail, the Learner's own marked and described, the sentence they can already say, and the way
 * to the whole ladder. Any level opens it.
 */
export function LadderClimb({
  done,
  level,
  say = null,
  onPress,
}: {
  done: readonly string[];
  level: LevelId;
  /** The rung whose sentence the Learner can say now, or null before the first one. */
  say?: string | null;
  onPress: () => void;
}) {
  const j = useJariya();
  return (
    <View testID="ladder-climb" style={[styles.panel, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
        {copy.grammarRouteTitle}
      </Text>
      <View style={styles.levels}>
        {LEVELS.map((l, i) => (
          <LevelStop
            key={l.id}
            level={l}
            done={done}
            here={l.id === level}
            first={i === 0}
            last={i === LEVELS.length - 1}
            onPress={onPress}
          />
        ))}
      </View>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.about, { color: j.soft }]}>
        {copy.ladderLevelAbout(level)}
      </Text>
      {say ? (
        <View testID="ladder-say" style={[styles.say, { borderTopColor: j.outline }]}>
          <View style={styles.sayHead}>
            <Picture name="boy" size={44} hidden />
            <View style={styles.sayWords}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.label, { color: j.goldText }]}>
                {copy.ladderSay}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.english, { color: j.ink }]}>
                {sentenceAt(say).english}
              </Text>
            </View>
          </View>
          <SentenceLine waypointId={say} size={26} />
        </View>
      ) : null}
      <Pressable
        testID="ladder-whole"
        accessibilityRole="button"
        onPress={onPress}
        hitSlop={8}
        style={({ pressed }) => [styles.whole, { borderTopColor: j.outline }, pressed && styles.pressed]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.wholeText, { color: j.accent }]}>
          {copy.ladderWhole}
        </Text>
        <Icon name="chevron" color={j.accent} size={16} />
      </Pressable>
    </View>
  );
}

function LevelStop({
  level,
  done,
  here,
  first,
  last,
  onPress,
}: {
  level: Level;
  done: readonly string[];
  here: boolean;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const j = useJariya();
  const rungs = levelRungs(level.id);
  const climbed = rungs.filter((w) => done.includes(w.id)).length;
  const empty = rungs.length === 0;
  const complete = !empty && climbed === rungs.length;
  const name = copy.ladderLevel(level.id);
  const tally = empty ? copy.ladderComing : copy.ladderLevelTally(climbed, rungs.length);
  return (
    <Pressable
      testID={`ladder-level-head-${level.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${here ? `${copy.ladderHere}, ` : ''}${copy.ladderLevelAbout(level.id)}, ${tally}. ${copy.ladderWhole}`}
      onPress={onPress}
      style={({ pressed }) => [styles.stop, pressed && styles.pressed]}
    >
      <StarStage use={levelPicture(level.id)} size={60} hue={level.id} hidden />
      <View testID={`ladder-level-${level.id}`} style={styles.rail}>
        {/* Two halves in a row, so the line turns round with the page in Arabic on every platform. */}
        <View style={styles.railLine}>
          <View style={[styles.railHalf, !first && { backgroundColor: j.outline }]} />
          <View style={[styles.railHalf, !last && { backgroundColor: j.outline }]} />
        </View>
        {complete ? (
          <View style={[styles.node, { backgroundColor: j.accent, borderColor: j.accent }]}>
            <Icon name="check" color={j.bg} size={12} />
          </View>
        ) : here ? (
          <View testID={`ladder-here-${level.id}`} style={[styles.node, { backgroundColor: j.gold, borderColor: j.goldFaint }]} />
        ) : (
          <View style={[styles.node, { backgroundColor: j.card, borderColor: j.outline }]} />
        )}
      </View>
      <Text maxFontSizeMultiplier={1.2} style={[styles.name, here && styles.nameHere, { color: here ? j.ink : j.soft }]}>
        {name}
      </Text>
      <Text
        testID={`ladder-tally-${level.id}`}
        maxFontSizeMultiplier={1.2}
        style={[styles.tally, { color: here ? j.goldText : j.soft }]}
      >
        {tally}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, paddingTop: 16, paddingHorizontal: 14, gap: 12 },
  heading: { fontFamily: font.display, fontSize: 20, lineHeight: 26, paddingHorizontal: 4 },
  // No gap: the rail runs unbroken from one level to the next.
  levels: { flexDirection: 'row', alignItems: 'flex-start' },
  stop: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4 },
  rail: { alignSelf: 'stretch', height: NODE + 4, alignItems: 'center', justifyContent: 'center' },
  railLine: { position: 'absolute', left: 0, right: 0, height: 2, flexDirection: 'row' },
  railHalf: { flex: 1 },
  node: { width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: font.ui, fontSize: 13, lineHeight: 17, textAlign: 'center', paddingHorizontal: 2 },
  nameHere: { fontFamily: font.uiSemiBold },
  tally: { fontFamily: font.ui, fontSize: 12, lineHeight: 16, textAlign: 'center', fontVariant: ['tabular-nums'] },
  about: { fontFamily: font.ui, fontSize: 14, lineHeight: 20, paddingHorizontal: 4 },
  say: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, paddingHorizontal: 4, gap: 4 },
  sayHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sayWords: { flex: 1, minWidth: 0 },
  label: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  english: { fontFamily: font.display, fontSize: 16, lineHeight: 22 },
  whole: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  wholeText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.8 },
});
