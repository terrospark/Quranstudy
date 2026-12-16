import { StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { TOTAL_AYAT, type HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { currentLanguage } from "../../i18n/store";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { arcPath } from "../methods/PlanVisuals";
import { useSky } from "../orbits/SkyPage";
import { JUZ_SIZES } from "../progress/quranIndex";

export interface JuzShare {
  /** Share of the juz memorized, 0..1. */
  held: number;
  /** Share of the juz being learned, 0..1, never more than 1 - held. */
  learning: number;
}

const clamp01 = (n: number) =>
  Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;

/** How much of each of the 30 juz is memorized and being learned. */
export function juzShares(summary: HifzSummary): JuzShare[] {
  return JUZ_SIZES.map((size, i) => {
    const c = summary.juzs[i + 1];
    const held = clamp01((c?.memorized ?? 0) / size);
    const learning = Math.min(clamp01((c?.learning ?? 0) / size), 1 - held);
    return { held, learning };
  });
}

/** A count in the Interface Language's digits and grouping. */
export const count = (n: number) =>
  new Intl.NumberFormat(currentLanguage()).format(Number.isFinite(n) ? n : 0);

const RING = 236;
const R = 104;
const STEP = (Math.PI * 2) / 30;
const GAP = 0.035;

/** The 30 juz as one ring, read clockwise from the top: gold where memorized, accent where being learned. */
function JuzRing({ shares }: { shares: JuzShare[] }) {
  const sky = useSky();
  const c = RING / 2;
  const span = STEP - GAP * 2;
  const start = (i: number) => -Math.PI / 2 + i * STEP + GAP;
  return (
    <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
      {shares.map((_, i) => (
        <Path
          key={`t${i}`}
          d={arcPath(c, c, R, start(i), start(i) + span)}
          stroke={sky.line}
          strokeWidth={6}
          fill="none"
        />
      ))}
      {shares.map((s, i) =>
        s.held > 0 ? (
          <Path
            key={`g${i}`}
            d={arcPath(c, c, R, start(i), start(i) + span * s.held)}
            stroke={sky.goldSoft}
            strokeWidth={16}
            strokeOpacity={0.55}
            fill="none"
          />
        ) : null,
      )}
      {shares.map((s, i) => {
        const heldEnd = start(i) + span * s.held;
        return [
          s.held > 0 ? (
            <Path
              key={`h${i}`}
              d={arcPath(c, c, R, start(i), heldEnd)}
              stroke={sky.gold}
              strokeWidth={9}
              fill="none"
            />
          ) : null,
          s.learning > 0 ? (
            <Path
              key={`l${i}`}
              d={arcPath(c, c, R, heldEnd, heldEnd + span * s.learning)}
              stroke={sky.cool}
              strokeWidth={9}
              fill="none"
            />
          ) : null,
        ];
      })}
    </Svg>
  );
}

/** One fact under the ring: a figure and what it counts. */
function Fact({ n, label, mark }: { n: number; label: string; mark?: string }) {
  const sky = useSky();
  return (
    <View style={styles.fact}>
      <View style={styles.factFigure}>
        {mark ? (
          <View style={[styles.mark, { backgroundColor: mark }]} />
        ) : null}
        <Text
          style={[styles.factValue, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {count(n)}
        </Text>
      </View>
      <Text
        style={[styles.factLabel, { color: sky.soft }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {label}
      </Text>
    </View>
  );
}

/**
 * The top of Your journey: the Memorize card's ring of 30 juz, grown to fill the page, with the
 * ayat memorized at its centre and three counts beneath it. Counts only, never percentages.
 */
export function JourneyHero({
  summary,
  wholeSurahs,
}: {
  summary: HifzSummary;
  wholeSurahs: number;
}) {
  const sky = useSky();
  const shares = juzShares(summary);
  const wholeJuz = shares.filter((s) => s.held >= 1).length;
  const memorized = summary.memorized;
  const learning = summary.learning;
  return (
    <View style={styles.wrap} testID="journey-hero">
      <View
        testID="journey-ring"
        accessible
        accessibilityRole="header"
        accessibilityLabel={`${copy.yourMemorizing}. ${copy.journeyHeroSpoken(memorized, TOTAL_AYAT)}`}
        style={styles.ring}
      >
        <JuzRing shares={shares} />
        <View style={styles.centre}>
          <Text
            testID="journey-memorized"
            style={[styles.big, { color: sky.ink }]}
            maxFontSizeMultiplier={1.15}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {count(memorized)}
          </Text>
          <Text
            style={[styles.of, { color: sky.soft }]}
            maxFontSizeMultiplier={1.3}
            numberOfLines={2}
          >
            {copy.journeyOfTotal(TOTAL_AYAT)}
          </Text>
        </View>
      </View>
      <View style={styles.facts}>
        <Fact n={wholeSurahs} label={copy.journeyFactSurahs(wholeSurahs)} />
        <View style={[styles.rule, { backgroundColor: sky.line }]} />
        <Fact n={wholeJuz} label={copy.journeyFactJuz(wholeJuz)} />
        <View style={[styles.rule, { backgroundColor: sky.line }]} />
        <Fact
          n={learning}
          label={copy.journeyFactLearning(learning)}
          mark={learning > 0 ? sky.cool : undefined}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: 22, paddingTop: 4 },
  ring: {
    width: RING,
    height: RING,
    alignItems: "center",
    justifyContent: "center",
  },
  centre: { alignItems: "center", width: R * 1.5 },
  big: {
    fontFamily: "Fraunces-SemiBold",
    fontSize: 50,
    lineHeight: 58,
    letterSpacing: -1,
    fontVariant: ["tabular-nums"],
  },
  of: {
    fontFamily: "Inter-Regular",
    fontSize: 13.5,
    lineHeight: 18,
    textAlign: "center",
  },
  facts: {
    flexDirection: "row",
    alignItems: "flex-start",
    alignSelf: "stretch",
  },
  fact: { flex: 1, alignItems: "center", gap: 2, paddingHorizontal: 4 },
  factFigure: { flexDirection: "row", alignItems: "center", gap: 6 },
  mark: { width: 7, height: 7, borderRadius: 4 },
  factValue: {
    fontFamily: "Fraunces-SemiBold",
    fontSize: 24,
    lineHeight: 30,
    fontVariant: ["tabular-nums"],
  },
  factLabel: {
    fontFamily: "Inter-Regular",
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: "center",
  },
  rule: { width: StyleSheet.hairlineWidth, alignSelf: "stretch", marginVertical: 6 },
});
