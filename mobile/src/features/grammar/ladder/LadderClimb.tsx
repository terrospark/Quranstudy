import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { StarStage } from '../StarStage';
import { levelPicture } from './levelPicture';
import { LEVELS, levelRungs, type Level, type LevelId } from '../route';

const NODE = 22;

/**
 * The whole ladder as one drawing on the Learn tab: the four levels stacked so the Learner climbs
 * up from the Ground, joined by one post. Each level lies as a short ladder of its own steps, the
 * climbed ones filled. Only the Learner's own level says what it is about. Any level opens the ladder.
 */
export function LadderClimb({
  done,
  level,
  onPress,
}: {
  done: readonly string[];
  level: LevelId;
  onPress: () => void;
}) {
  const j = useJariya();
  // Drawn top-down from Level 3 so the Ground stands at the foot.
  const upward = [...LEVELS].reverse();
  return (
    <View testID="ladder-climb" style={[styles.panel, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      {upward.map((l, i) => (
        <LevelRow
          key={l.id}
          level={l}
          done={done}
          here={l.id === level}
          top={i === 0}
          foot={i === upward.length - 1}
          onPress={onPress}
        />
      ))}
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

function LevelRow({
  level,
  done,
  here,
  top,
  foot,
  onPress,
}: {
  level: Level;
  done: readonly string[];
  here: boolean;
  top: boolean;
  foot: boolean;
  onPress: () => void;
}) {
  const j = useJariya();
  const rungs = levelRungs(level.id);
  const climbed = rungs.filter((w) => done.includes(w.id)).length;
  const empty = rungs.length === 0;
  const complete = !empty && climbed === rungs.length;
  const name = copy.ladderLevel(level.id);
  const about = copy.ladderLevelAbout(level.id);
  const tally = empty ? copy.ladderComing : copy.ladderLevelTally(climbed, rungs.length);
  return (
    <Pressable
      testID={`ladder-level-head-${level.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${here ? `${copy.ladderHere}, ` : ''}${about}, ${tally}. ${copy.ladderWhole}`}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View testID={`ladder-level-${level.id}`} style={styles.post}>
        <View
          style={[
            styles.postLine,
            { backgroundColor: j.outline },
            top && styles.postTop,
            foot && styles.postFoot,
          ]}
        />
        {complete ? (
          <View style={[styles.node, { backgroundColor: j.accent, borderColor: j.accent }]}>
            <Icon name="check" color={j.bg} size={13} />
          </View>
        ) : here ? (
          <View testID={`ladder-here-${level.id}`} style={[styles.halo, { borderColor: j.goldFaint }]}>
            <View style={[styles.node, styles.hereNode, { backgroundColor: j.gold, borderColor: j.gold }]} />
          </View>
        ) : (
          <View style={[styles.node, { backgroundColor: j.card, borderColor: empty ? j.outline : j.soft }]} />
        )}
      </View>
      <View style={[styles.body, here && styles.bodyHere]}>
        <View style={styles.nameRow}>
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.name, { color: empty ? j.soft : j.ink }, here && styles.nameHere]}
          >
            {name}
          </Text>
          <Text
            testID={`ladder-tally-${level.id}`}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.tally, { color: here ? j.goldText : j.soft }]}
          >
            {tally}
          </Text>
        </View>
        {here ? (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.about, { color: j.soft }]}>
            {about}
          </Text>
        ) : null}
        {empty ? null : <Steps total={rungs.length} climbed={rungs.map((w) => done.includes(w.id))} />}
      </View>
      <View style={styles.picture}>
        <StarStage use={levelPicture(level.id)} size={here ? 84 : 62} hue={level.id} hidden />
      </View>
    </Pressable>
  );
}

/** A level's steps as a short ladder lying on its side: two rails, one rung per step. */
function Steps({ total, climbed }: { total: number; climbed: boolean[] }) {
  const j = useJariya();
  return (
    <View style={styles.steps} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.rail, styles.railTop, { backgroundColor: j.outline }]} />
      <View style={[styles.rail, styles.railBottom, { backgroundColor: j.outline }]} />
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[
            styles.rung,
            climbed[i] ? { backgroundColor: j.accent, width: 3 } : { backgroundColor: j.outline },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth, paddingTop: 6, paddingHorizontal: 16, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 14, minHeight: 64 },
  post: { width: NODE + 8, alignItems: 'center', justifyContent: 'center' },
  postLine: { position: 'absolute', top: 0, bottom: 0, width: 2, borderRadius: 1 },
  postTop: { top: '50%' },
  postFoot: { bottom: '50%' },
  node: {
    width: NODE,
    height: NODE,
    borderRadius: NODE / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hereNode: { width: 16, height: 16, borderRadius: 8 },
  halo: {
    width: NODE + 8,
    height: NODE + 8,
    borderRadius: (NODE + 8) / 2,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picture: { width: 84, alignItems: 'center', justifyContent: 'center', paddingVertical: 4 },
  body: { flex: 1, minWidth: 0, paddingVertical: 12, gap: 6, justifyContent: 'center' },
  bodyHere: { paddingVertical: 16 },
  nameRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' },
  name: { fontFamily: font.display, fontSize: 17, lineHeight: 23 },
  nameHere: { fontSize: 20, lineHeight: 26 },
  tally: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  about: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  steps: {
    height: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 1,
  },
  rail: { position: 'absolute', left: 0, right: 0, height: 1.5, borderRadius: 1 },
  railTop: { top: 0 },
  railBottom: { bottom: 0 },
  rung: { width: 2, height: 12, borderRadius: 1 },
  whole: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 6,
  },
  wholeText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.8 },
});
