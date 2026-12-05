import { router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Path, Polyline, Text as SvgText } from "react-native-svg";
import { targetLabel, useTarget } from "../../api/hifz";
import { useChapters } from "../../api/queries";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";
import { Shimmer } from "../../ui/Shimmer";
import { openTarget, targetLine } from "../memorize/TargetCard";
import { SkyPanel, SkySection, useSky } from "../orbits/SkyPage";

type Pt = [number, number];

/** Points along a cubic Bézier. */
function cubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return [
      u * u * u * p0[0] +
        3 * u * u * t * p1[0] +
        3 * u * t * t * p2[0] +
        t * t * t * p3[0],
      u * u * u * p0[1] +
        3 * u * u * t * p1[1] +
        3 * u * t * t * p2[1] +
        t * t * t * p3[1],
    ];
  });
}

const TRACK = "M10 52 C80 52 90 18 160 30 S250 54 300 18";
const POINTS: Pt[] = [
  ...cubic([10, 52], [80, 52], [90, 18], [160, 30], 24),
  ...cubic([160, 30], [230, 42], [250, 54], [300, 18], 24).slice(1),
];
const LENGTHS = POINTS.reduce<number[]>((acc, p, i) => {
  const prev = POINTS[i - 1];
  acc.push(
    i === 0 || !prev
      ? 0
      : acc[i - 1]! + Math.hypot(p[0] - prev[0], p[1] - prev[1]),
  );
  return acc;
}, []);
const TOTAL = LENGTHS[LENGTHS.length - 1]!;

/** The walked part of the path for a share of 0..1, and where "You" stands. */
function walked(share: number): { points: Pt[]; you: Pt } {
  const s = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
  const goal = s * TOTAL;
  const n = Math.max(
    1,
    LENGTHS.findIndex((l) => l >= goal),
  );
  const points = POINTS.slice(0, n + 1);
  return { points, you: points[points.length - 1]! };
}

/** The target as a winding path from the start to the goal, with "You" on it; "Change" opens the plan. */
export function TargetPath({ learnerId }: { learnerId: string }) {
  const sky = useSky();
  const target = useTarget(learnerId);
  const chapters = useChapters();
  const list = chapters.data ?? [];

  let body;
  if (target.error) {
    body = (
      <ErrorCard
        error={target.error}
        message={copy.errorMemorize}
        onRetry={() => void target.refetch()}
      />
    );
  } else if (!target.data) {
    body = <Shimmer width="100%" height={120} radius={24} />;
  } else if (!target.data.target || !target.data.progress) {
    body = (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.setTarget}
        onPress={() => openTarget(learnerId)}
      >
        <SkyPanel sky={sky} style={styles.invite}>
          <View style={styles.inviteText}>
            <Text
              style={[styles.title, { color: sky.ink }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {copy.setTarget}
            </Text>
            <Text
              style={[styles.sub, { color: sky.soft }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {copy.setTargetBody}
            </Text>
          </View>
          <Text
            style={[styles.chevron, { color: sky.ink }]}
            importantForAccessibility="no"
          >
            ›
          </Text>
        </SkyPanel>
      </Pressable>
    );
  } else {
    const { target: t, progress: p } = target.data;
    const { points, you } = walked(p.total > 0 ? p.memorized / p.total : 0);
    const goal = targetLabel(t, list);
    body = (
      <SkyPanel sky={sky}>
        <View style={styles.head}>
          <Text
            style={[styles.title, { color: sky.ink }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {goal}
          </Text>
          <Pressable
            testID="target-change"
            accessibilityRole="button"
            accessibilityLabel={`${copy.profileTargetChange}, ${goal}`}
            onPress={() => router.push("/memorize/plan")}
            hitSlop={12}
            style={styles.change}
          >
            <Text
              style={[styles.changeText, { color: sky.cool }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {copy.profileTargetChange}
            </Text>
          </Pressable>
        </View>
        <Text
          style={[styles.sub, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {targetLine(t, p, list)}
        </Text>
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Svg width="100%" height={78} viewBox="-6 -4 324 78">
            <Path
              d={TRACK}
              stroke={sky.line}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
            />
            <Polyline
              points={points.map((q) => q.join(",")).join(" ")}
              stroke={sky.gold}
              strokeWidth={5}
              strokeLinecap="round"
              fill="none"
            />
            <Circle
              cx={10}
              cy={52}
              r={5}
              fill={sky.gold}
              stroke={sky.gold}
              strokeWidth={2}
            />
            <Circle
              cx={300}
              cy={18}
              r={5}
              fill={sky.panel}
              stroke={sky.gold}
              strokeWidth={2}
            />
            <Circle
              cx={you[0]}
              cy={you[1]}
              r={8}
              fill={sky.gold}
              stroke={sky.gold}
              strokeWidth={2}
            />
            <SvgText
              x={you[0]}
              y={you[1] > 35 ? you[1] + 20 : you[1] - 12}
              textAnchor="middle"
              fontSize={11}
              fontWeight="600"
              fill={sky.soft}
            >
              {copy.profileTargetYou}
            </SvgText>
          </Svg>
        </View>
      </SkyPanel>
    );
  }

  return (
    <View>
      <SkySection label={copy.profileTarget} sky={sky} />
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  title: {
    fontFamily: "Inter-SemiBold",
    fontSize: 16,
    lineHeight: 21,
    flexShrink: 1,
  },
  sub: {
    fontFamily: "Inter-Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 3,
  },
  change: {
    minHeight: 44,
    minWidth: 44,
    alignItems: "flex-end",
    justifyContent: "center",
  },
  changeText: { fontFamily: "Inter-SemiBold", fontSize: 14, lineHeight: 19 },
  invite: { flexDirection: "row", alignItems: "center", gap: 12 },
  inviteText: { flex: 1 },
  chevron: { fontSize: 24, lineHeight: 28 },
});
