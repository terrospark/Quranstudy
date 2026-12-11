import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useGuestTasteSample } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';

/**
 * Interactive "Taste of Al-Fatihah" (1:1-1:2) experience for Guests (Q16 / ADR 0008).
 * Zero sign-up wall; lets Guests toggle attested ر-ح-م patterns and preview fading glosses,
 * then gently invites them to create a free Learner profile.
 */
export function GuestTasteCard() {
  const j = useJariya();
  const { data } = useGuestTasteSample();
  const [started, setStarted] = useState(false);
  const [patternIdx, setPatternIdx] = useState(0);

  const patterns = data?.sarfPreview.attestedPatterns ?? [
    {
      wazn: 'فَعْلَان',
      formLabel: 'vast mercy',
      lemma: 'رَحْمَٰن',
      sampleArabic: 'ٱلرَّحْمَـٰنِ',
      sampleVerseKey: '1:1',
      sampleGloss: 'the Most Gracious',
    },
    {
      wazn: 'فَعِيل',
      formLabel: 'enduring mercy',
      lemma: 'رَحِيم',
      sampleArabic: 'ٱلرَّحِيمِ',
      sampleVerseKey: '1:1',
      sampleGloss: 'the Most Merciful',
    },
  ];
  const active = patterns[patternIdx] ?? patterns[0]!;

  return (
    <Card style={[styles.card, { borderColor: j.goldBadge, borderWidth: 1 }]} testID="guest-taste-card">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>
        {copy.teacherGuestTitle}
      </Text>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.body, { color: j.soft }]}>
        {copy.teacherGuestBody}
      </Text>

      {!started ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void haptics.select();
            setStarted(true);
          }}
          style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
            {copy.teacherGuestStart}
          </Text>
        </Pressable>
      ) : (
        <View style={styles.sampleWrap}>
          <View style={styles.radicals}>
            {['ر', 'ح', 'م'].map((r) => (
              <View key={r} style={[styles.radBox, { borderColor: j.goldBadge, backgroundColor: j.surface }]}>
                <Text accessibilityLanguage="ar" style={[styles.radText, { color: j.goldText }]}>
                  {r}
                </Text>
              </View>
            ))}
          </View>
          <View style={styles.dialRow}>
            {patterns.map((p, idx) => (
              <Pressable
                key={p.wazn}
                accessibilityRole="button"
                onPress={() => {
                  void haptics.tick();
                  setPatternIdx(idx);
                }}
                style={[
                  styles.dialBtn,
                  {
                    backgroundColor: idx === patternIdx ? j.buttonFill : j.surface,
                    borderColor: j.outline,
                  },
                ]}
              >
                <Text
                  accessibilityLanguage="ar"
                  style={[styles.dialText, { color: idx === patternIdx ? j.buttonInk : j.ink }]}
                >
                  {p.wazn}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text accessibilityLanguage="ar" style={[styles.sampleArabic, { color: j.ink }]}>
            {active.sampleArabic}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.soft }]}>
            {active.sampleGloss} ({active.sampleVerseKey})
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.prompt, { color: j.muted }]}>
            {copy.teacherGuestSavePrompt}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/account' as never)}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.btnText, { color: j.buttonInk }]}>
              {copy.signIn}
            </Text>
          </Pressable>
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 18, gap: 10 },
  title: { fontSize: 19, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  primaryBtn: { minHeight: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18 },
  btnText: { fontSize: 15, fontWeight: '700' },
  sampleWrap: { gap: 12, alignItems: 'center', paddingTop: 6 },
  radicals: { flexDirection: 'row-reverse', gap: 10 },
  radBox: { minWidth: 48, minHeight: 48, borderWidth: 1.5, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  radText: { fontFamily: 'AmiriQuran', fontSize: 22, lineHeight: 50, writingDirection: 'rtl' },
  dialRow: { flexDirection: 'row-reverse', gap: 10 },
  dialBtn: { minHeight: 44, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center' },
  dialText: { fontFamily: 'AmiriQuran', fontSize: 18, lineHeight: 41, writingDirection: 'rtl' },
  sampleArabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 59, writingDirection: 'rtl' },
  gloss: { fontSize: 15, fontWeight: '600' },
  prompt: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
});
