import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { arcPath } from "../methods/PlanVisuals";
import type { SkyPalette } from "../orbits/skyPalette";
import { juzShares } from "./ProfileHeader";

const SIZE = 52;
const R = 21;
const STEP = (Math.PI * 2) / 30;

/** A small ring of the 30 juz, gold where memorized. */
function MiniRing({
  summary,
  sky,
}: {
  summary?: HifzSummary;
  sky: SkyPalette;
}) {
  const shares = summary ? juzShares(summary) : [];
  const c = SIZE / 2;
  return (
    <Svg width={SIZE} height={SIZE}>
      {Array.from({ length: 30 }, (_, i) => {
        const a0 = -Math.PI / 2 + i * STEP + 0.05;
        const span = STEP - 0.1;
        const held = shares[i]?.held ?? 0;
        return [
          <Path
            key={`b${i}`}
            d={arcPath(c, c, R, a0, a0 + span)}
            stroke={sky.line}
            strokeWidth={4}
            fill="none"
          />,
          held > 0 ? (
            <Path
              key={`h${i}`}
              d={arcPath(c, c, R, a0, a0 + span * held)}
              stroke={sky.gold}
              strokeWidth={5}
              fill="none"
            />
          ) : null,
        ];
      })}
    </Svg>
  );
}

/** The Memorize tab's way into Your journey: the juz ring in small, and how far the learner has come. */
export function JourneyCard({
  summary,
  sky,
  onPress,
}: {
  summary?: HifzSummary;
  sky: SkyPalette;
  onPress: () => void;
}) {
  const sub = summary?.memorized
    ? copy.journeyCardSub(summary.memorized)
    : copy.journeyCardEmpty;
  return (
    <Pressable
      testID="journey-card"
      accessibilityRole="button"
      accessibilityLabel={`${copy.yourMemorizing}. ${sub}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: sky.panel,
          borderColor: sky.gold,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <MiniRing summary={summary} sky={sky} />
      <View style={styles.words}>
        <Text
          style={[styles.title, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.yourMemorizing}
        </Text>
        <Text
          style={[styles.sub, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {sub}
        </Text>
      </View>
      <Text
        style={[styles.chevron, { color: sky.gold }]}
        importantForAccessibility="no"
      >
        ›
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginHorizontal: 14,
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
  },
  words: { flex: 1, gap: 2 },
  title: { fontFamily: "Inter-SemiBold", fontSize: 17 },
  sub: { fontFamily: "Inter-Regular", fontSize: 13.5 },
  chevron: { fontFamily: "Inter-Regular", fontSize: 28, lineHeight: 30 },
});
