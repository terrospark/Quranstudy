import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { coverPicture } from '../content/pictures';
import { levelRungs, openChapter, waypointLabel, type LevelId, type Waypoint } from '../route';
import { hueOf, StarStage } from '../StarStage';

const ITEM = 108;
const EDGE = 20;

/** How many steps the row holds: a short walk ahead. The whole ladder is one tap below. */
const SHOWN = 12;

/**
 * The next steps of the Learner's own level as a row of pictures to slide through. It starts one step
 * back, so what was just climbed is in sight too, and it starts there without scrolling, because an
 * opening scroll leaves the row empty in a right-to-left interface. None looks locked: every one opens.
 */
export function StepShelf({ level, done, nextId }: { level: LevelId; done: readonly string[]; nextId: string | null }) {
  const rungs = levelRungs(level);
  if (rungs.length === 0) return null;
  const from = Math.max(0, Math.min(rungs.findIndex((w) => w.id === nextId) - 1, rungs.length - SHOWN));
  return (
    <ScrollView testID="step-shelf" horizontal showsHorizontalScrollIndicator={false} style={styles.shelf} contentContainerStyle={styles.content}>
      {rungs.slice(from, from + SHOWN).map((w) => (
        <ShelfStep key={w.id} rung={w} done={done.includes(w.id)} next={w.id === nextId} />
      ))}
    </ScrollView>
  );
}

function ShelfStep({ rung, done, next }: { rung: Waypoint; done: boolean; next: boolean }) {
  const j = useJariya();
  const picture = coverPicture(rung.id);
  const label = copy.grammarRouteLesson(waypointLabel(rung));
  return (
    <Pressable
      testID={`shelf-${rung.id}`}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${rung.point}, ${done ? copy.grammarRouteFoundMark : copy.grammarRouteNotFound}`}
      onPress={() => {
        void haptics.select();
        openChapter(rung);
      }}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <View>
        {picture ? <StarStage use={picture} size={92} hue={hueOf(rung.id)} hidden /> : null}
        {done ? (
          <View style={[styles.tick, { backgroundColor: j.accent, borderColor: j.bg }]}>
            <Icon name="check" color={j.bg} size={13} />
          </View>
        ) : null}
      </View>
      <View style={[styles.label, next && { backgroundColor: j.buttonFill }]}>
        <Text maxFontSizeMultiplier={1.3} style={[styles.labelText, { color: next ? j.buttonInk : j.ink }]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // The row runs to both screen edges, past the stack's own margin.
  shelf: { marginHorizontal: -EDGE, flexGrow: 0 },
  content: { paddingHorizontal: EDGE - 8, paddingVertical: 4 },
  item: { width: ITEM, alignItems: 'center', gap: 6 },
  tick: {
    position: 'absolute',
    bottom: 2,
    end: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { minHeight: 26, borderRadius: 13, paddingHorizontal: 10, paddingVertical: 4, justifyContent: 'center' },
  labelText: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  pressed: { opacity: 0.8 },
});
