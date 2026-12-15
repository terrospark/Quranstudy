import { Pressable, StyleSheet, View } from "react-native";
import { targetLabel, useTarget } from "../../api/hifz";
import { useChapters } from "../../api/queries";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";
import { Shimmer } from "../../ui/Shimmer";
import { openTarget, targetLine } from "../memorize/TargetCard";
import { useSky } from "../orbits/SkyPage";

const KNOT = 12;

/** The target as one line and a thread from start to goal, a knot where the learner stands. Tap to change it. */
export function TargetThread({ learnerId }: { learnerId: string }) {
  const sky = useSky();
  const target = useTarget(learnerId);
  const chapters = useChapters();
  const list = chapters.data ?? [];

  if (target.error)
    return (
      <ErrorCard
        error={target.error}
        message={copy.errorMemorize}
        onRetry={() => void target.refetch()}
      />
    );
  if (!target.data) return <Shimmer width="100%" height={56} radius={12} />;

  const { target: t, progress: p } = target.data;
  if (!t || !p) {
    return (
      <Pressable
        testID="target-set"
        accessibilityRole="button"
        accessibilityLabel={copy.setTarget}
        onPress={() => openTarget(learnerId)}
        style={({ pressed }) => [
          styles.invite,
          { borderColor: sky.line, opacity: pressed ? 0.7 : 1 },
        ]}
      >
        <View style={styles.inviteText}>
          <Text
            style={[styles.goal, { color: sky.ink }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {copy.setTarget}
          </Text>
          <Text
            style={[styles.line, { color: sky.soft }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {copy.setTargetBody}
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

  const share =
    p.total > 0 ? Math.min(1, Math.max(0, p.memorized / p.total)) : 0;
  const goal = targetLabel(t, list);
  return (
    <Pressable
      testID="target-thread"
      accessibilityRole="button"
      accessibilityLabel={`${copy.targetLabelTitle}: ${targetLine(t, p, list)}. ${copy.profileTargetChange}`}
      onPress={() => openTarget(learnerId)}
      style={({ pressed }) => [styles.wrap, { opacity: pressed ? 0.7 : 1 }]}
    >
      <View style={styles.head}>
        <Text
          style={[styles.label, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.targetLabelTitle}
        </Text>
        <Text
          style={[styles.change, { color: sky.cool }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.profileTargetChange}
        </Text>
      </View>
      <Text
        accessibilityLiveRegion="polite"
        style={[styles.goal, { color: sky.ink }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {targetLine(t, p, list)}
      </Text>
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={copy.targetProgress(goal)}
        accessibilityValue={{
          min: 0,
          max: p.total,
          now: Math.min(p.memorized, p.total),
        }}
        style={styles.track}
      >
        <View style={[styles.thread, { backgroundColor: sky.line }]} />
        <View
          style={[
            styles.walked,
            { width: `${share * 100}%`, backgroundColor: sky.gold },
          ]}
        />
        <View
          style={[
            styles.knot,
            {
              left: `${share * 100}%`,
              backgroundColor: sky.gold,
              borderColor: sky.base,
            },
          ]}
        />
        <View style={[styles.end, { borderColor: sky.gold }]} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  head: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  label: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
  change: { fontFamily: "Inter-SemiBold", fontSize: 13, lineHeight: 18 },
  goal: { fontFamily: "Inter-SemiBold", fontSize: 15.5, lineHeight: 21 },
  line: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
  track: {
    height: KNOT + 8,
    justifyContent: "center",
    marginHorizontal: KNOT / 2,
  },
  thread: { position: "absolute", left: 0, right: 0, height: 2 },
  walked: { position: "absolute", left: 0, height: 3, borderRadius: 2 },
  knot: {
    position: "absolute",
    width: KNOT,
    height: KNOT,
    marginLeft: -KNOT / 2,
    borderRadius: KNOT / 2,
    borderWidth: 2,
  },
  end: {
    position: "absolute",
    right: -5,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  invite: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
  },
  inviteText: { flex: 1, gap: 2 },
  chevron: { fontFamily: "Inter-Regular", fontSize: 26, lineHeight: 28 },
});
