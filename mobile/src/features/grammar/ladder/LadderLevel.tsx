import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { Card } from '../../../ui/primitives/Card';
import { coverPicture } from '../content/pictures';
import { hueOf, StarStage } from '../StarStage';
import { levelPicture } from './levelPicture';
import { levelRungs, openChapter, waypointLabel, type Level, type Waypoint } from '../route';

interface Props {
  level: Level;
  done: readonly string[];
  /** Rungs due for Steadying: each carries a quiet word. */
  due?: readonly string[];
  /** The Learner's own level: its name is marked. */
  here: boolean;
  /** Rungs listed under the heading. */
  open: boolean;
  onPress: () => void;
  /** What a press does, for a screen reader. */
  pressLabel: string;
}

/**
 * One level of the ladder: its name, what it is about, how far up it the Learner is, and (open)
 * its rungs between two rails. A level whose chapters are not written says so and lists nothing.
 */
const NONE: readonly string[] = [];

export function LadderLevel({ level, done, due = NONE, here, open, onPress, pressLabel }: Props) {
  const j = useJariya();
  const rungs = levelRungs(level.id);
  const climbed = rungs.filter((w) => done.includes(w.id)).length;
  const name = copy.ladderLevel(level.id);
  const empty = rungs.length === 0;
  const tally = empty ? copy.ladderComing : copy.ladderLevelTally(climbed, rungs.length);
  return (
    <Card style={styles.card} testID={`ladder-level-${level.id}`}>
      <Pressable
        testID={`ladder-level-head-${level.id}`}
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${here ? `${copy.ladderHere}, ` : ''}${copy.ladderLevelAbout(level.id)}, ${tally}. ${pressLabel}`}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        style={({ pressed }) => [styles.head, pressed && styles.pressed]}
      >
        <StarStage use={levelPicture(level.id)} size={68} hue={level.id} hidden />
        <View style={styles.grow}>
          <View style={styles.nameRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>
              {name}
            </Text>
            {here ? <View testID={`ladder-here-${level.id}`} style={[styles.here, { backgroundColor: j.gold }]} /> : null}
          </View>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.about, { color: j.soft }]}>
            {copy.ladderLevelAbout(level.id)}
          </Text>
        </View>
        <Text testID={`ladder-tally-${level.id}`} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tally, { color: j.soft }]}>
          {tally}
        </Text>
        <View style={open ? styles.turned : undefined}>
          <Icon name="chevron" color={j.soft} size={16} />
        </View>
      </Pressable>
      {empty ? null : (
        <View style={styles.pips} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {rungs.map((w) => (
            <View key={w.id} style={[styles.pip, { backgroundColor: done.includes(w.id) ? j.accent : j.cardBorder }]} />
          ))}
        </View>
      )}
      {open && !empty ? (
        <View testID={`ladder-rungs-${level.id}`} style={styles.rungs}>
          {!level.reviewed ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
              {copy.ladderNotReviewed}
            </Text>
          ) : null}
          {rungs.map((w, i) => (
            <RungRow key={w.id} rung={w} done={done.includes(w.id)} due={due.includes(w.id)} first={i === 0} last={i === rungs.length - 1} />
          ))}
        </View>
      ) : null}
    </Card>
  );
}

/** A climbed / not-climbed mark that differs in shape, not only colour, set on the ladder's rail. */
function RailMark({ done, first, last }: { done: boolean; first: boolean; last: boolean }) {
  const j = useJariya();
  return (
    <View style={styles.rail}>
      <View style={[styles.railLine, { backgroundColor: j.outline }, first && styles.railFirst, last && styles.railLast]} />
      {done ? (
        <View style={[styles.mark, { backgroundColor: j.accent, borderColor: j.accent }]}>
          <Icon name="check" color={j.bg} size={14} />
        </View>
      ) : (
        <View style={[styles.mark, { borderColor: j.soft, backgroundColor: j.card }]} />
      )}
    </View>
  );
}

function RungRow({ rung, done, due, first, last }: { rung: Waypoint; done: boolean; due: boolean; first: boolean; last: boolean }) {
  const j = useJariya();
  const label = copy.grammarRouteLesson(waypointLabel(rung));
  const picture = coverPicture(rung.id);
  return (
    <Pressable
      testID={`route-${rung.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${rung.point}, ${done ? copy.grammarRouteFoundMark : copy.grammarRouteNotFound}${due ? `, ${copy.ladderDue}` : ''}`}
      onPress={() => openChapter(rung)}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <RailMark done={done} first={first} last={last} />
      {picture ? (
        <View style={styles.rowPicture}>
          <StarStage use={picture} size={64} hue={hueOf(rung.id)} hidden />
        </View>
      ) : null}
      <View style={styles.rowText}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lesson, { color: j.soft }]}>
          {due ? `${label} · ${copy.ladderDue}` : label}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.point, { color: j.ink }]}>
          {rung.point}
        </Text>
      </View>
      <View style={styles.rowEnd}>
        <Icon name="chevron" color={j.soft} size={18} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: 16, paddingVertical: 6, borderRadius: 24 },
  head: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  grow: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  here: { width: 8, height: 8, borderRadius: 4 },
  about: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
  tally: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  turned: { transform: [{ rotate: '90deg' }] },
  pips: { flexDirection: 'row', gap: 2, paddingBottom: 10 },
  pip: { flex: 1, height: 4, borderRadius: 2 },
  rungs: { paddingBottom: 6 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, paddingBottom: 8 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  rowText: { flex: 1, minWidth: 0, paddingVertical: 10, justifyContent: 'center' },
  rowPicture: { justifyContent: 'center', paddingVertical: 4 },
  rowEnd: { justifyContent: 'center' },
  rail: { width: 22, alignItems: 'center', justifyContent: 'center' },
  railLine: { position: 'absolute', top: 0, bottom: 0, width: 2 },
  railFirst: { top: '50%' },
  railLast: { bottom: '50%' },
  mark: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  lesson: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  point: { fontFamily: font.display, fontSize: 16, lineHeight: 22 },
  pressed: { opacity: 0.85 },
});
