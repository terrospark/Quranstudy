import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTeacherFeed, useUpdateTeacherPrefs, type FocusTrackType } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { ComprehensionMushafCard } from './ComprehensionMushafCard';
import { MushafWordPreview } from './MushafAyah';
import { ReferenceDrawer } from './ReferenceDrawer';
import { SlateCard } from './SlateCard';

const TRACK_OPTIONS: readonly { id: FocusTrackType; label: () => string }[] = [
  { id: 'prayer_surahs', label: () => copy.teacherTrackPrayer },
  { id: 'juz_amma', label: () => copy.teacherTrackJuzAmma },
  { id: 'hifz_current', label: () => copy.teacherTrackHifz },
  { id: 'daily_portion', label: () => copy.teacherTrackDaily },
];

interface Props {
  learnerId: string | null;
}

/**
 * Unified Classical Arabic Teacher Engine feed for the Learn tab (Q1-Q2 / ADR 0008).
 * Replaces the static lesson list and separate Words/Grammar tiles with:
 * - Focus Track switcher + coverage + Reference drawer button
 * - Next Ayah Lesson card: the word to learn, drawn from the Mushaf by reference (ADR 0009)
 * - 604-Page Fading Comprehension Lens card
 * Due words live in the one Review queue, not here.
 */
export function TeacherFeed({ learnerId }: Props) {
  const j = useJariya();
  const feed = useTeacherFeed(learnerId);
  const updatePrefs = useUpdateTeacherPrefs(learnerId);
  const [refOpen, setRefOpen] = useState(false);

  const activeTrack = feed.data?.prefs.focus_track_type ?? 'prayer_surahs';

  // Ayah Lessons sit under the lesson path; if they cannot load, the path above stays and this
  // section stays out of the way rather than putting an error in the middle of the Learn tab.
  if (feed.error && !feed.data) return null;

  const data = feed.data;

  return (
    <View style={styles.stack} testID="teacher-feed">
      {/* Focus Track pills + Reference drawer trigger */}
      <View style={styles.topRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trackRow}>
          {TRACK_OPTIONS.map((t) => {
            const active = activeTrack === t.id;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                onPress={() => {
                  void haptics.select();
                  updatePrefs.mutate({ focusTrackType: t.id });
                }}
                style={[
                  styles.trackPill,
                  {
                    backgroundColor: active ? j.buttonFill : j.surface,
                    borderColor: active ? j.buttonFill : j.outline,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.trackLabel, { color: active ? j.buttonInk : j.ink }]}
                >
                  {t.label()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void haptics.tick();
            setRefOpen(true);
          }}
          style={[styles.refBtn, { borderColor: j.outline, backgroundColor: j.surface }]}
          testID="teacher-reference-button"
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.refBtnText, { color: j.ink }]}>
            {copy.teacherReference}
          </Text>
        </Pressable>
      </View>

      {data?.slate ? <SlateCard key={data.slate.verseKey} learnerId={learnerId} verseKey={data.slate.verseKey} /> : null}

      {/* Hero Next i+1 Session card */}
      {data?.nextTarget ? (
        <Card style={[styles.hero, { borderColor: j.goldBadge, borderWidth: 1 }]} testID="teacher-next-card">
          <View style={styles.heroHeader}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.goldText }]}>
              {copy.teacherNextSession}
            </Text>
            {data.coverage.totalTokens > 0 ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.covText, { color: j.soft }]}>
                {data.coverage.percent}%
              </Text>
            ) : null}
          </View>
          {data.nextTarget.example ? (
            <MushafWordPreview verseKey={data.nextTarget.example.verseKey} location={data.nextTarget.example.location} />
          ) : null}
          {data.nextTarget.corpusOccurrences > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.occText, { color: j.muted }]}>
              {data.nextTarget.corpusOccurrences}×
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void haptics.select();
              router.push('/practice/teacher-session' as never);
            }}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryBtnText, { color: j.buttonInk }]}>
              {copy.teacherStartSession}
            </Text>
          </Pressable>
        </Card>
      ) : null}

      {/* Generalized 604-Page Comprehension Lens card */}
      <View style={styles.pad}>
        <ComprehensionMushafCard learnerId={learnerId} pageNumber={1} />
      </View>

      <ReferenceDrawer visible={refOpen} onClose={() => setRefOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  pad: { paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20 },
  trackRow: { gap: 8, paddingVertical: 2 },
  trackPill: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center' },
  trackLabel: { fontSize: 13, fontWeight: '600' },
  refBtn: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  refBtnText: { fontSize: 13, fontWeight: '600' },
  hero: { marginHorizontal: 20, padding: 18, gap: 10 },
  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 13, fontWeight: '700' },
  covText: { fontSize: 13, fontWeight: '600' },
  occText: { fontSize: 13 },
  primaryBtn: { minHeight: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
});
