import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { SarfForgeResponse, TerminologyMode } from '../../api/teacher';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';

interface Props {
  data: SarfForgeResponse;
  terminologyMode: TerminologyMode;
}

/**
 * Interactive Sarf Forge (Root x Wazn Synthesizer + Word Dissector — ADR 0008).
 * Strictly displays only corpus-attested Quranic patterns (Zero-Synthesis Invariant).
 */
export function SarfForge({ data, terminologyMode }: Props) {
  const j = useJariya();
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [revealedSlices, setRevealedSlices] = useState<Record<string, boolean>>({});
  const patterns = data.forge.attestedPatterns;
  const active = patterns[selectedIdx] ?? null;

  const heading =
    terminologyMode === 'intuitive' ? copy.teacherSarfForge : copy.teacherSarfForgeClassical;

  return (
    <View style={styles.wrap} testID="sarf-forge">
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heading, { color: j.ink }]}>
        {heading}
      </Text>

      {/* 3-letter Root Anvil */}
      <View style={styles.anvilRow}>
        {data.forge.radicals.map((rad, idx) => (
          <View
            key={`${rad}-${idx}`}
            style={[styles.radicalBox, { backgroundColor: j.surface, borderColor: j.goldBadge }]}
          >
            <Text
              accessibilityLanguage="ar"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.radicalText, { color: j.goldText }]}
            >
              {rad}
            </Text>
          </View>
        ))}
      </View>

      {/* Corpus-attested Pattern (Wazn) Dial */}
      {patterns.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dial}>
          {patterns.map((slot, idx) => {
            const isSelected = idx === selectedIdx;
            return (
              <Pressable
                key={`${slot.wazn}-${slot.lemma}`}
                accessibilityRole="button"
                onPress={() => {
                  void haptics.select();
                  setSelectedIdx(idx);
                }}
                style={[
                  styles.dialChip,
                  {
                    backgroundColor: isSelected ? j.buttonFill : j.surface,
                    borderColor: isSelected ? j.buttonFill : j.outline,
                  },
                ]}
              >
                <Text
                  accessibilityLanguage="ar"
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.dialArabic, { color: isSelected ? j.buttonInk : j.ink }]}
                >
                  {slot.wazn}
                </Text>
                {slot.verbForm && terminologyMode !== 'intuitive' ? (
                  <Text
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    style={[styles.dialSub, { color: isSelected ? j.buttonInk : j.soft }]}
                  >
                    Form {slot.verbForm}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {active ? (
        <View style={[styles.previewCard, { backgroundColor: j.card, borderColor: j.outline }]}>
          <Text
            accessibilityLanguage="ar"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.sampleArabic, { color: j.ink }]}
          >
            {active.sampleArabic}
          </Text>
          {active.sampleGloss ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.gloss, { color: j.soft }]}>
              {active.sampleGloss} ({active.sampleVerseKey})
            </Text>
          ) : null}
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meta, { color: j.muted }]}>
            {active.formLabel} · {active.occurrences}×
          </Text>
        </View>
      ) : null}

      {/* Word Dissector (swipe/tap to uncover clitics + root) */}
      {data.dissectSamples.length > 0 ? (
        <View style={styles.dissectSection}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.subHeading, { color: j.soft }]}>
            {copy.teacherSarfDissect}
          </Text>
          {data.dissectSamples.slice(0, 2).map((sample) => {
            const opened = Boolean(revealedSlices[sample.location]);
            return (
              <Pressable
                key={sample.location}
                accessibilityRole="button"
                onPress={() => {
                  void haptics.tick();
                  setRevealedSlices((prev) => ({ ...prev, [sample.location]: !prev[sample.location] }));
                }}
                style={[styles.dissectCard, { backgroundColor: j.card, borderColor: j.outline }]}
              >
                <Text
                  accessibilityLanguage="ar"
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.sampleArabic, { color: j.ink }]}
                >
                  {sample.arabic}
                </Text>
                {opened ? (
                  <View style={styles.sliceRow}>
                    {sample.slices.map((sl, i) => (
                      <View
                        key={`${sample.location}-${i}`}
                        style={[
                          styles.slicePill,
                          {
                            backgroundColor: sl.kind === 'stem' ? j.goldBadge : j.surface,
                            borderColor: j.outline,
                          },
                        ]}
                      >
                        <Text
                          accessibilityLanguage="ar"
                          maxFontSizeMultiplier={MAX_FONT_SCALE}
                          style={[styles.sliceText, { color: j.ink }]}
                        >
                          {sl.arabic}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.footnote, { color: j.muted }]}>
        {copy.teacherSarfAttestedNote}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14 },
  heading: { fontSize: 18, fontWeight: '700' },
  subHeading: { fontSize: 14, fontWeight: '600' },
  anvilRow: { flexDirection: 'row-reverse', justifyContent: 'center', gap: 12 },
  radicalBox: {
    minWidth: 56,
    minHeight: 56,
    borderWidth: 1.5,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  radicalText: { fontFamily: 'AmiriQuran', fontSize: 24, lineHeight: 54, writingDirection: 'rtl' },
  dial: { gap: 10, paddingVertical: 4 },
  dialChip: {
    minHeight: 48,
    minWidth: 72,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialArabic: { fontFamily: 'AmiriQuran', fontSize: 20, lineHeight: 45, writingDirection: 'rtl' },
  dialSub: { fontSize: 11, fontWeight: '600' },
  previewCard: { borderWidth: 1, borderRadius: 14, padding: 16, alignItems: 'center', gap: 6 },
  sampleArabic: { fontFamily: 'AmiriQuran', fontSize: 26, lineHeight: 59, writingDirection: 'rtl' },
  gloss: { fontSize: 15, textAlign: 'center' },
  meta: { fontSize: 13 },
  dissectSection: { gap: 10 },
  dissectCard: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 8, alignItems: 'center' },
  sliceRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  slicePill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  sliceText: { fontFamily: 'AmiriQuran', fontSize: 18, lineHeight: 41, writingDirection: 'rtl' },
  footnote: { fontSize: 12, textAlign: 'center' },
});
