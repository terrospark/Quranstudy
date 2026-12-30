import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from '../grammar/grammarNav';
import { useRouteLearnerId } from '../grammar/routeStore';
import { ROADMAP_LABELS as L } from './labels';
import { ROADMAP_LEVELS, ROADMAP_UNITS, unitById } from './levels';
import { seedLearnerFromRoute, useRoadmap } from './progressStore';

const NONE: readonly string[] = [];

/**
 * The general-Arabic roadmap: six levels, each a list of units. Level 1's units are the Ground
 * chapters. Other levels say they are not written yet. Progress is the roadmap's own (ADR 0023).
 */
export function RoadmapScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useRouteLearnerId();
  const unitsDone = useRoadmap((s) => (learnerId ? s.unitsDone[learnerId] : undefined) ?? NONE);
  const [open, setOpen] = useState<readonly number[]>([1]);

  // Carry old Ladder progress over once, when the screen opens for this Learner.
  useEffect(() => {
    seedLearnerFromRoute(learnerId);
  }, [learnerId]);

  const toggle = (n: number) => setOpen((now) => (now.includes(n) ? now.filter((x) => x !== n) : [...now, n]));
  const doneUnits = unitsDone.filter((id) => unitById(id)).length;

  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="roadmap">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} label={L.back} />
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
            {L.title}
          </Text>
          {learnerId ? null : (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
              {L.noLearner}
            </Text>
          )}
          {ROADMAP_LEVELS.map((level) => {
            const shown = open.includes(level.id);
            const units = ROADMAP_UNITS.filter((u) => u.levelId === level.id);
            const levelDone = units.filter((u) => unitsDone.includes(u.id)).length;
            return (
              <Card key={level.id} testID={`roadmap-level-${level.id}`}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: shown }}
                  accessibilityLabel={L.levelName(level.number)}
                  onPress={() => {
                    void haptics.select();
                    toggle(level.id);
                  }}
                  style={styles.levelHead}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.levelName, { color: j.ink }]}>
                    {L.levelName(level.number)}
                  </Text>
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                    {units.length === 0 ? L.notWritten : L.unitsDone(levelDone, units.length)}
                  </Text>
                </Pressable>
                {shown
                  ? units.map((u, i) => {
                      const finished = unitsDone.includes(u.id);
                      return (
                        <Pressable
                          key={u.id}
                          testID={`roadmap-unit-${u.id}`}
                          accessibilityRole="button"
                          accessibilityLabel={`${i + 1}. ${u.title}${finished ? `, ${L.done}` : ''}`}
                          onPress={() => {
                            void haptics.select();
                            router.push(`/practice/roadmap-unit?unit=${encodeURIComponent(u.id)}` as never);
                          }}
                          style={styles.unit}
                        >
                          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.unitText, { color: j.ink }]}>
                            {`${i + 1}. ${u.title}`}
                          </Text>
                          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: finished ? j.ink : j.soft }]}>
                            {finished ? L.markedDone : L.open}
                          </Text>
                        </Pressable>
                      );
                    })
                  : null}
                {units.length === 0 && shown ? (
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.small, { color: j.soft }]}>
                    {L.notWritten}
                  </Text>
                ) : null}
              </Card>
            );
          })}
          <Text testID="roadmap-count" style={[styles.small, { color: j.soft }]}>
            {L.unitsDone(doneUnits, ROADMAP_UNITS.length)}
          </Text>
        </Column>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 12 },
  title: { fontFamily: font.display, fontSize: 26, lineHeight: 32 },
  body: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: font.ui, fontSize: 13, lineHeight: 19 },
  levelHead: { gap: 4, paddingVertical: 4 },
  levelName: { fontFamily: font.display, fontSize: 18, lineHeight: 24 },
  unit: { paddingVertical: 10, gap: 2 },
  unitText: { fontFamily: font.ui, fontSize: 16, lineHeight: 22 },
});
