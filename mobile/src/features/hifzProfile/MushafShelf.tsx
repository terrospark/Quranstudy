import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { haptics } from "../../haptics";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyPanel, useSky } from "../orbits/SkyPage";
import { JUZ_SIZES } from "../progress/quranIndex";
import { juzShares } from "./ProfileHeader";

const ROWS = [
  Array.from({ length: 15 }, (_, i) => i + 1),
  Array.from({ length: 15 }, (_, i) => i + 16),
];

/**
 * The 30 juz as spines on a two-shelf bookcase, each filled by what is memorized.
 * The first tap names a juz; a second tap on it opens it.
 */
export function MushafShelf({
  summary,
  onOpenJuz,
}: {
  summary: HifzSummary;
  onOpenJuz: (juz: number) => void;
}) {
  const sky = useSky();
  const [picked, setPicked] = useState<number | null>(null);
  const shares = juzShares(summary);
  const have = (j: number) =>
    Math.min(summary.juzs[j]?.memorized ?? 0, JUZ_SIZES[j - 1]!);
  const whole = shares.filter((s) => s.held >= 1).length;

  const tap = (j: number) => {
    void haptics.select();
    if (picked === j) onOpenJuz(j);
    else setPicked(j);
  };

  return (
    <SkyPanel sky={sky} style={styles.panel}>
      {ROWS.map((row, r) => (
        <View key={r}>
          <View style={styles.spines}>
            {row.map((j) => {
              const s = shares[j - 1]!;
              const full = s.held >= 1;
              return (
                <Pressable
                  key={j}
                  testID={`juz-${j}`}
                  accessibilityRole="button"
                  accessibilityLabel={copy.profileShelfSpine(
                    j,
                    have(j),
                    JUZ_SIZES[j - 1]!,
                  )}
                  accessibilityState={{ selected: picked === j }}
                  onPress={() => tap(j)}
                  style={[
                    styles.spine,
                    {
                      backgroundColor: sky.chip,
                      borderColor: picked === j ? sky.cool : sky.chipEdge,
                    },
                    picked === j && styles.picked,
                  ]}
                >
                  <View
                    style={[
                      styles.fill,
                      { height: `${s.held * 100}%`, backgroundColor: sky.gold },
                    ]}
                  />
                  {s.learning > 0 ? (
                    <View
                      style={[
                        styles.fill,
                        {
                          bottom: `${s.held * 100}%`,
                          height: `${s.learning * 100}%`,
                          backgroundColor: sky.cool,
                          opacity: 0.6,
                        },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.number,
                      { color: full ? sky.base : sky.soft },
                    ]}
                    maxFontSizeMultiplier={1.2}
                    importantForAccessibility="no"
                  >
                    {String(j)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.plank, { backgroundColor: sky.line }]} />
        </View>
      ))}
      <View style={styles.note}>
        <Text
          style={[styles.noteText, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityLiveRegion="polite"
        >
          {picked === null
            ? copy.profileShelfHint
            : copy.profileShelfCaption(
                picked,
                have(picked),
                JUZ_SIZES[picked - 1]!,
              )}
        </Text>
        <Text
          style={[styles.noteText, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.profileShelfToGo(30 - whole)}
        </Text>
      </View>
    </SkyPanel>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  spines: { flexDirection: "row", gap: 4 },
  spine: {
    flex: 1,
    height: 58,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  picked: { borderWidth: 2 },
  fill: { position: "absolute", left: 0, right: 0, bottom: 0 },
  number: {
    fontFamily: "Inter-SemiBold",
    fontSize: 9,
    lineHeight: 12,
    textAlign: "center",
    marginBottom: 3,
  },
  plank: { height: 6, borderRadius: 3, marginTop: 3, marginBottom: 10 },
  note: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  noteText: {
    fontFamily: "Inter-Regular",
    fontSize: 12.5,
    lineHeight: 17,
    flexShrink: 1,
  },
});
