import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useActiveLearnerId } from '../../api/queries';
import { useCompleteTeacherSession, useTeacherSession } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

type Beat = 'encounter' | 'drill' | 'unlock' | 'impact';

/**
 * Inductive 4-Beat Session screen (ADR 0008):
 * 1. Encounter & Notice in authentic Quranic ayahs
 * 2. Interactive meaning-in-context drills
 * 3. Direct i+1 ayah comprehension check
 * 4. Verified corpus impact + FIRe completion
 */
export function TeacherSessionScreen() {
  const j = useJariya();
  const learnerId = useActiveLearnerId();
  const { data, isLoading } = useTeacherSession(learnerId);
  const complete = useCompleteTeacherSession(learnerId);
  const [beat, setBeat] = useState<Beat>('encounter');
  const [drillIdx, setDrillIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const session = data?.session ?? null;

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]}>
        <Text style={{ color: j.soft }}>{copy.teacherNextSession}</Text>
      </View>
    );
  }

  if (!session) {
    return (
      <View style={[styles.center, { backgroundColor: j.bg }]}>
        <Text style={{ color: j.soft }}>{copy.stageDone}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/learn')}
          style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.btnText, { color: j.buttonInk }]}>{copy.done}</Text>
        </Pressable>
      </View>
    );
  }

  const drills = session.beats.drills;
  const activeDrill = drills[drillIdx] ?? null;

  const finishSession = async () => {
    const passed = drills.length === 0 || correctCount >= Math.ceil(drills.length / 2);
    const verseKey =
      session.beats.unlockAyah?.verseKey ??
      session.beats.encounter.ayahs[0]?.verseKey ??
      '1:1';
    await complete.mutateAsync({
      targetNodeId: session.target.nodeId,
      verseKey,
      passed,
      sourceAction: 'ayah_comprehension',
    });
    setBeat('impact');
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: j.bg }}
      contentContainerStyle={styles.content}
      testID="teacher-session-screen"
    >
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.replace('/learn')}
          style={styles.closeBtn}
        >
          <Text style={{ color: j.soft }}>{copy.cancel}</Text>
        </Pressable>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.beatLabel, { color: j.goldText }]}>
          {beat === 'encounter'
            ? copy.teacherBeatEncounter
            : beat === 'drill'
              ? copy.teacherBeatDrill
              : beat === 'unlock'
                ? copy.teacherBeatUnlock
                : copy.teacherBeatImpact}
        </Text>
      </View>

      {beat === 'encounter' ? (
        <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
          <Text
            accessibilityLanguage="ar"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.targetArabic, { color: j.ink }]}
          >
            {session.target.arabicLabel}
          </Text>
          {session.target.gloss ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.soft }]}>
              {session.target.gloss}
            </Text>
          ) : null}
          {session.beats.encounter.ayahs.map((a) => (
            <Text key={a.verseKey} style={[styles.verseRef, { color: j.muted }]}>
              {a.verseKey}
            </Text>
          ))}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void haptics.select();
              setBeat(drills.length > 0 ? 'drill' : 'unlock');
            }}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.btnText, { color: j.buttonInk }]}>{copy.teacherNextSession}</Text>
          </Pressable>
        </View>
      ) : null}

      {beat === 'drill' && activeDrill ? (
        <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
          <Text
            accessibilityLanguage="ar"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.targetArabic, { color: j.ink }]}
          >
            {activeDrill.arabic}
          </Text>
          <View style={styles.options}>
            {activeDrill.options.map((opt, idx) => {
              const isPicked = picked === idx;
              const isCorrect = idx === activeDrill.answer;
              return (
                <Pressable
                  key={`${activeDrill.id}-${idx}`}
                  accessibilityRole="button"
                  disabled={picked !== null}
                  onPress={() => {
                    void haptics.tick();
                    setPicked(idx);
                    if (isCorrect) setCorrectCount((c) => c + 1);
                  }}
                  style={[
                    styles.optBtn,
                    {
                      borderColor: isPicked ? (isCorrect ? j.goldText : j.accent) : j.outline,
                      backgroundColor: j.surface,
                    },
                  ]}
                >
                  <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.optText, { color: j.ink }]}>
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {picked !== null ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setPicked(null);
                if (drillIdx + 1 < drills.length) setDrillIdx((i) => i + 1);
                else setBeat('unlock');
              }}
              style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
            >
              <Text style={[styles.btnText, { color: j.buttonInk }]}>{copy.teacherNextSession}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {beat === 'unlock' ? (
        <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
          {session.beats.unlockAyah ? (
            <>
              <Text style={[styles.verseRef, { color: j.goldText }]}>
                {session.beats.unlockAyah.verseKey} · {session.beats.unlockAyah.knownBeforePercent}% →{' '}
                {session.beats.unlockAyah.knownAfterPercent}%
              </Text>
            </>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={complete.isPending}
            onPress={() => void finishSession()}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.btnText, { color: j.buttonInk }]}>{copy.done}</Text>
          </Pressable>
        </View>
      ) : null}

      {beat === 'impact' ? (
        <View style={[styles.card, { backgroundColor: j.card, borderColor: j.outline }]}>
          {session.beats.impact.corpusOccurrences > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.impactNum, { color: j.goldText }]}>
              {session.beats.impact.corpusOccurrences}×
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => router.replace('/learn')}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.btnText, { color: j.buttonInk }]}>{copy.done}</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 16 },
  content: { padding: 20, gap: 16 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  closeBtn: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  beatLabel: { fontSize: 13, fontWeight: '700' },
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 14, alignItems: 'center' },
  targetArabic: { fontFamily: 'AmiriQuran', fontSize: 32, lineHeight: 72, writingDirection: 'rtl' },
  gloss: { fontSize: 16, textAlign: 'center' },
  verseRef: { fontSize: 14, fontWeight: '600' },
  options: { width: '100%', gap: 10 },
  optBtn: { minHeight: 48, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 16, justifyContent: 'center' },
  optText: { fontSize: 15, fontWeight: '500' },
  primaryBtn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 24, justifyContent: 'center', alignItems: 'center', width: '100%' },
  btnText: { fontSize: 15, fontWeight: '700' },
  impactNum: { fontSize: 36, fontWeight: '800' },
});
