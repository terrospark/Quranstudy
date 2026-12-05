import { StyleSheet, View } from "react-native";
import type { HifzProfile } from "../../api/types";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyPanel, SkySection, useSky } from "../orbits/SkyPage";

type Band = "firm" | "steady" | "revise";
const MAX_CHIPS = 6;

/** Memorized surahs sorted into Firm, Steady and Needs revising, with the ones to revise named. No scores. */
export function StrengthBands({
  chapters,
  names,
}: {
  chapters: HifzProfile["chapters"];
  names: Record<number, string>;
}) {
  const sky = useSky();
  const of = (b: Band) => chapters.filter((c) => c.strength === b);
  const total = chapters.filter((c) => c.strength !== null).length;
  const bands: { key: Band; label: string; color: string }[] = [
    { key: "firm", label: copy.profileFirm, color: sky.gold },
    { key: "steady", label: copy.profileSteady, color: sky.goldSoft },
    { key: "revise", label: copy.profileRevise, color: sky.cool },
  ];
  const revise = of("revise");

  return (
    <View>
      <SkySection
        label={copy.profileStrength}
        note={total > 0 ? copy.profileStrengthNote : undefined}
        sky={sky}
      />
      <SkyPanel sky={sky} style={styles.panel}>
        {total === 0 ? (
          <Text
            testID="strength-empty"
            style={[styles.empty, { color: sky.soft }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {copy.profileStrengthEmpty}
          </Text>
        ) : (
          bands.map((b) => {
            const n = of(b.key).length;
            const count = copy.profileSurahCount(n);
            return (
              <View key={b.key}>
                <View
                  testID={`band-${b.key}`}
                  accessible
                  accessibilityLabel={copy.profileBandSpoken(b.label, count)}
                >
                  <View style={styles.head}>
                    <Text
                      style={[styles.label, { color: sky.ink }]}
                      maxFontSizeMultiplier={MAX_FONT_SCALE}
                    >
                      {b.label}
                    </Text>
                    <Text
                      style={[styles.count, { color: sky.soft }]}
                      maxFontSizeMultiplier={MAX_FONT_SCALE}
                    >
                      {count}
                    </Text>
                  </View>
                  <View style={[styles.track, { backgroundColor: sky.chip }]}>
                    <View
                      style={[
                        styles.fill,
                        { flex: n, backgroundColor: b.color },
                      ]}
                    />
                    <View style={{ flex: total - n }} />
                  </View>
                </View>
                {b.key === "revise" && revise.length > 0 ? (
                  <View style={styles.chips}>
                    {revise.slice(0, MAX_CHIPS).map((c) => (
                      <View
                        key={c.chapter}
                        testID="revise-chip"
                        style={[
                          styles.chip,
                          {
                            backgroundColor: sky.chip,
                            borderColor: sky.chipEdge,
                          },
                        ]}
                      >
                        <Text
                          style={[styles.chipText, { color: sky.ink }]}
                          maxFontSizeMultiplier={MAX_FONT_SCALE}
                        >
                          {names[c.chapter] ?? copy.surahNumber(c.chapter)}
                        </Text>
                      </View>
                    ))}
                    {revise.length > MAX_CHIPS ? (
                      <View
                        style={[styles.chip, { borderColor: sky.chipEdge }]}
                      >
                        <Text
                          style={[styles.chipText, { color: sky.soft }]}
                          maxFontSizeMultiplier={MAX_FONT_SCALE}
                        >
                          {copy.profileMore(revise.length - MAX_CHIPS)}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </SkyPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 14 },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
    gap: 12,
  },
  label: {
    fontFamily: "Inter-SemiBold",
    fontSize: 13.5,
    lineHeight: 18,
    flexShrink: 1,
  },
  count: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
  track: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  fill: { borderRadius: 4 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 },
  chip: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  chipText: { fontFamily: "Inter-Regular", fontSize: 12, lineHeight: 16 },
  empty: { fontFamily: "Inter-Regular", fontSize: 13.5, lineHeight: 19 },
});
