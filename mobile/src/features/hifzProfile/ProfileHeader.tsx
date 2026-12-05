import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import type { HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { Icon } from "../../ui/icons";
import { arcPath } from "../methods/PlanVisuals";
import { useSky } from "../orbits/SkyPage";
import { JUZ_SIZES } from "../progress/quranIndex";
import { hijriMonthLabel } from "./hijriMonth";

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

/** The highest complete juz, which names the learner's title, or null. */
function topJuz(shares: JuzShare[]): number | null {
  for (let j = 30; j >= 1; j--) if (shares[j - 1]!.held >= 1) return j;
  return null;
}

function sinceLabel(since: string): string {
  return (
    hijriMonthLabel(since) ??
    new Date(`${since}T12:00:00Z`).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    })
  );
}

const RING = 150;
const R = 70;
const STEP = (Math.PI * 2) / 30;

/** One ring of 30 arcs: every juz, filled gold by what is memorized and accent by what is being learned. */
function JuzRing({ shares }: { shares: JuzShare[] }) {
  const sky = useSky();
  const c = RING / 2;
  return (
    <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
      {shares.map((_, i) => {
        const a0 = -Math.PI / 2 + i * STEP + 0.03;
        const a1 = a0 + STEP - 0.06;
        return (
          <Path
            key={i}
            d={arcPath(c, c, R, a0, a1)}
            stroke={sky.line}
            strokeWidth={5}
            fill="none"
            strokeLinecap="round"
          />
        );
      })}
      {shares.map((s, i) => {
        if (s.held <= 0) return null;
        const a0 = -Math.PI / 2 + i * STEP + 0.03;
        const end = a0 + (STEP - 0.06) * s.held;
        return (
          <Path
            key={`g${i}`}
            d={arcPath(c, c, R, a0, end)}
            stroke={sky.goldSoft}
            strokeWidth={11}
            fill="none"
            strokeLinecap="round"
          />
        );
      })}
      {shares.map((s, i) => {
        const a0 = -Math.PI / 2 + i * STEP + 0.03;
        const span = STEP - 0.06;
        const heldEnd = a0 + span * s.held;
        return [
          s.held > 0 ? (
            <Path
              key={`h${i}`}
              d={arcPath(c, c, R, a0, heldEnd)}
              stroke={sky.gold}
              strokeWidth={7}
              fill="none"
              strokeLinecap="round"
            />
          ) : null,
          s.learning > 0 ? (
            <Path
              key={`l${i}`}
              d={arcPath(c, c, R, heldEnd, heldEnd + span * s.learning)}
              stroke={sky.cool}
              strokeWidth={7}
              fill="none"
            />
          ) : null,
        ];
      })}
    </Svg>
  );
}

/** The top of Your memorizing: initial in a ring of the 30 juz, name, since when, and a title once a juz is whole. */
export function ProfileHeader({
  name,
  since,
  summary,
  onEdit,
}: {
  name: string;
  since: string | null;
  summary: HifzSummary;
  onEdit: () => void;
}) {
  const sky = useSky();
  const shares = juzShares(summary);
  const whole = shares.filter((s) => s.held >= 1).length;
  const top = topJuz(shares);
  const initial = name.trim().charAt(0).toLocaleUpperCase();
  return (
    <View style={styles.wrap}>
      <View style={styles.ringWrap}>
        <JuzRing shares={shares} />
        <View
          style={[
            styles.avatar,
            { backgroundColor: sky.panel, borderColor: sky.panelEdge },
          ]}
        >
          <Text
            style={[styles.initial, { color: sky.ink }]}
            maxFontSizeMultiplier={1}
          >
            {initial}
          </Text>
        </View>
        <View style={[styles.rank, { backgroundColor: sky.gold }]}>
          <Text
            style={[styles.rankText, { color: sky.base }]}
            maxFontSizeMultiplier={1.4}
          >
            {copy.profileJuzHeld(whole)}
          </Text>
        </View>
        <Pressable
          testID="profile-edit"
          accessibilityRole="button"
          accessibilityLabel={copy.profileEdit}
          onPress={onEdit}
          hitSlop={10}
          style={[
            styles.edit,
            { backgroundColor: sky.chip, borderColor: sky.chipEdge },
          ]}
        >
          <Icon name="person" size={16} color={sky.ink} />
        </Pressable>
      </View>
      {name ? (
        <Text
          accessibilityRole="header"
          style={[styles.name, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {name}
        </Text>
      ) : null}
      {since ? (
        <Text
          style={[styles.since, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.profileSince(sinceLabel(since))}
        </Text>
      ) : null}
      {top !== null ? (
        <View
          style={[
            styles.title,
            { backgroundColor: sky.goldSoft, borderColor: sky.gold },
          ]}
        >
          <Text
            style={[styles.titleText, { color: sky.ink }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {copy.profileHafizOf(copy.profileJuzName(top))}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", paddingTop: 8 },
  ringWrap: { width: RING, height: RING },
  avatar: {
    position: "absolute",
    top: 24,
    left: 24,
    right: 24,
    bottom: 24,
    borderRadius: RING,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: "Inter-SemiBold", fontSize: 40, lineHeight: 48 },
  rank: {
    position: "absolute",
    bottom: 0,
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  rankText: { fontFamily: "Inter-SemiBold", fontSize: 11.5, lineHeight: 15 },
  edit: {
    position: "absolute",
    top: 4,
    right: -6,
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  name: {
    fontFamily: "Inter-SemiBold",
    fontSize: 25,
    lineHeight: 31,
    letterSpacing: -0.4,
    marginTop: 12,
    textAlign: "center",
  },
  since: {
    fontFamily: "Inter-Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
    textAlign: "center",
  },
  title: {
    marginTop: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  titleText: {
    fontFamily: "Inter-SemiBold",
    fontSize: 14,
    lineHeight: 19,
    textAlign: "center",
  },
});
