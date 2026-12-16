import { router } from "../../navigation/router";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHifzProfile } from "../../api/hifz";
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useMe,
} from "../../api/queries";
import type { HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { Loading } from "../../features/hifzTest/HifzTestSession";
import { monthGrid } from "../../features/hifzProfile/hijriMonth";
import { JourneyHero } from "../../features/hifzProfile/JourneyHero";
import { MonthBeads } from "../../features/hifzProfile/MonthBeads";
import { SurahTabs } from "../../features/hifzProfile/SurahTabs";
import { TargetThread } from "../../features/hifzProfile/TargetThread";
import { memPlanText as t } from "../../features/memorize/memPlanText";
import { VERSE_COUNTS } from "../../features/progress/quranIndex";
import { useJariya } from "../../theme/theme";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";
import { Icon } from "../../ui/icons";

const leave = () =>
  router.canGoBack() ? router.back() : router.replace("/memorize");
const EMPTY: HifzSummary = {
  memorized: 0,
  learning: 0,
  chapters: {},
  juzs: {},
};

/** Today on the device's calendar, as YYYY-MM-DD. */
function todayIso(now: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/**
 * Your journey (the Memorize tab links here): only what the learner has done. The ring of 30 juz
 * with the ayat memorized, the target, this month's practice as beads, and the surahs by state.
 * Marking ayat happens on each surah's own page, which every surah row opens.
 */
export function HifzProfileScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();
  const [now] = useState(() => new Date());
  const grid = monthGrid(now);
  const profile = useHifzProfile(learnerId, grid);
  const today = todayIso(now);

  const page = (children: React.ReactNode) => (
    <View style={[styles.root, { backgroundColor: j.bg }]} testID="hifz-profile">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 40 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t.backToMemorize}
          onPress={leave}
          style={({ pressed }) => [
            styles.back,
            {
              backgroundColor: j.card,
              borderColor: j.cardBorder,
              opacity: pressed ? 0.75 : 1,
            },
          ]}
        >
          <Icon name="back" color={j.ink} size={20} />
        </Pressable>
        {children}
      </ScrollView>
    </View>
  );

  if (!me.data && me.error)
    return page(<ErrorCard error={me.error} onRetry={() => void me.refetch()} />);
  if (me.data && !learnerId) {
    return page(
      <Text
        style={[styles.caption, { color: j.soft }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {copy.learnAddProfile}
      </Text>,
    );
  }
  if (!learnerId) return page(<Loading />);

  const failed = summary.error ?? profile.error;
  if ((!summary.data && !summary.error) || (!profile.data && !profile.error))
    return page(<Loading />);
  if (failed || !profile.data) {
    return page(
      <ErrorCard
        error={failed ?? new Error("profile")}
        message={copy.errorMemorize}
        onRetry={() => {
          void summary.refetch();
          void profile.refetch();
        }}
      />,
    );
  }

  const s = summary.data ?? EMPTY;
  const p = profile.data;
  const wholeSurahs = p.chapters.filter(
    (c) => c.memorized >= (VERSE_COUNTS[c.chapter - 1] ?? Infinity),
  ).length;

  return page(
    <>
      <JourneyHero summary={s} wholeSurahs={wholeSurahs} />
      <TargetThread learnerId={learnerId} />
      <MonthBeads grid={grid} days={p.days} today={today} />
      <SurahTabs chapters={p.chapters} list={chapters.data ?? []} today={today} />
    </>,
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 28, paddingHorizontal: 20 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: -12,
  },
  caption: {
    fontFamily: "Inter-Regular",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
});
