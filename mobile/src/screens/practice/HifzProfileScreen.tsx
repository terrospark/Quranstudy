import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHifzProfile, useTarget, type Target } from "../../api/hifz";
import {
  useActiveLearnerId,
  useChapters,
  useHifzSummary,
  useJuzs,
  useMe,
} from "../../api/queries";
import type { HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { Loading } from "../../features/hifzTest/HifzTestSession";
import { monthGrid } from "../../features/hifzProfile/hijriMonth";
import { Milestones } from "../../features/hifzProfile/Milestones";
import { MonthCalendar } from "../../features/hifzProfile/MonthCalendar";
import { MushafShelf } from "../../features/hifzProfile/MushafShelf";
import {
  ProfileHeader,
  juzShares,
} from "../../features/hifzProfile/ProfileHeader";
import { StatRow } from "../../features/hifzProfile/StatRow";
import { StrengthBands } from "../../features/hifzProfile/StrengthBands";
import { SurahTabs } from "../../features/hifzProfile/SurahTabs";
import { AyahGrid } from "../../features/memorize/AyahGrid";
import { memPlanText as t } from "../../features/memorize/memPlanText";
import { QuranSky } from "../../features/memorize/QuranSky";
import { SummaryChips } from "../../features/memorize/SummaryChips";
import { juzFor } from "../../features/memorize/SurahGrid";
import { TargetCard } from "../../features/memorize/TargetCard";
import { JUZ_STARTS, VERSE_COUNTS } from "../../features/progress/quranIndex";
import { useJariya } from "../../theme/theme";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";
import { Icon } from "../../ui/icons";
import { Card } from "../../ui/primitives/Card";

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

/** The surah the ayah grid opens on: the first surah of the target, else Al-Fatihah. */
export function gridChapter(target: Target | null | undefined): number {
  if (target?.scope === "surahs" && target.fromChapter) return target.fromChapter;
  if (target?.scope === "juz" && target.juz) return JUZ_STARTS[target.juz - 1]?.[0] ?? 1;
  return 1;
}

/**
 * Your memorizing (the Memorize tab links here): the target, Memorized and Learning tiles, one
 * surah's ayat to mark, and the 114-star sky that picks which surah the grid shows.
 */
export function HifzProfileScreen() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const target = useTarget(learnerId);
  const chapters = useChapters();
  const juzs = useJuzs();
  const [picked, setPicked] = useState<number | null>(null);
  const [now] = useState(() => new Date());
  const grid = monthGrid(now);
  const profile = useHifzProfile(learnerId, grid);
  const today = todayIso(now);
  const scroll = useRef<ScrollViewInstance>(null);
  const gridTop = useRef(0);

  const page = (children: React.ReactNode) => (
    <View style={[styles.root, { backgroundColor: j.bg }]} testID="hifz-profile">
      <ScrollView
        ref={scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 },
        ]}
      >
        <View style={styles.header}>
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
          <View style={styles.headerText}>
            <Text
              accessibilityRole="header"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.title, { color: j.ink }]}
            >
              {t.memPlanTitle}
            </Text>
            <Text
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.subtitle, { color: j.soft }]}
            >
              {t.memPlanSubtitle}
            </Text>
          </View>
        </View>
        {children}
      </ScrollView>
    </View>
  );

  if (!me.data && me.error)
    return page(
      <View style={styles.pad}>
        <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
      </View>,
    );
  if (me.data && !learnerId) {
    return page(
      <Text
        style={[styles.caption, styles.pad, { color: j.soft }]}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
      >
        {copy.learnAddProfile}
      </Text>,
    );
  }
  if (!learnerId) return page(<Loading />);

  const list = chapters.data ?? [];
  const chapter = picked ?? gridChapter(target.data?.target);
  const found = list.find((c) => c.id === chapter);
  const name = found?.nameSimple ?? copy.surahNumber(chapter);
  const verses = found?.versesCount ?? VERSE_COUNTS[chapter - 1] ?? 0;
  const juzList = juzs.data ?? [];

  // The journey sections below the plan, as on the earlier sky page.
  let journey: React.ReactNode;
  const failed = summary.error ?? profile.error;
  if ((!summary.data && !summary.error) || (!profile.data && !profile.error)) {
    journey = <Loading />;
  } else if (failed || !profile.data) {
    journey = (
      <View style={styles.pad}>
        <ErrorCard
          error={failed ?? new Error("profile")}
          message={copy.errorMemorize}
          onRetry={() => {
            void summary.refetch();
            void profile.refetch();
          }}
        />
      </View>
    );
  } else {
    const s = summary.data ?? EMPTY;
    const p = profile.data;
    const learner =
      me.data?.learners.find((l) => l.id === learnerId)?.displayName ?? "";
    const wholeJuz = juzShares(s).filter((x) => x.held >= 1).length;
    const wholeSurahs = p.chapters.filter(
      (c) => c.memorized >= (VERSE_COUNTS[c.chapter - 1] ?? Infinity),
    ).length;
    const names = Object.fromEntries(list.map((c) => [c.id, c.nameSimple]));
    journey = (
      <View style={[styles.pad, styles.journey]}>
        <ProfileHeader
          name={learner}
          since={p.since}
          summary={s}
          onEdit={() => router.push("/account/profile")}
        />
        <StatRow
          ayat={s.memorized}
          surahs={wholeSurahs}
          juz={wholeJuz}
          days={p.daysTotal}
        />
        <MushafShelf
          summary={s}
          onOpenJuz={(n) => {
            const start = JUZ_STARTS[n - 1];
            if (start) router.push(`/memorize/surah/${start[0]}`);
          }}
          chapters={list}
          onOpenSurah={(id) => router.push(`/memorize/surah/${id}`)}
        />
        <Milestones items={p.milestones} />
        <MonthCalendar grid={grid} days={p.days} today={today} />
        <StrengthBands chapters={p.chapters} names={names} />
        <SurahTabs chapters={p.chapters} list={list} today={today} />
      </View>
    );
  }

  return page(
    <>
      <TargetCard learnerId={learnerId} />
      <SummaryChips learnerId={learnerId} />
      <View onLayout={(e) => (gridTop.current = e.nativeEvent.layout.y)}>
        <AyahGrid
          key={chapter}
          learnerId={learnerId}
          chapter={chapter}
          name={name}
          versesCount={verses}
          juzOf={(verse) => juzFor(juzList, chapter, verse)}
        />
      </View>
      <View style={styles.pad}>
        <Card style={styles.skyCard}>
          <QuranSky
            summary={summary.data}
            chapters={list}
            onSelect={(n) => {
              setPicked(n);
              scroll.current?.scrollTo({ y: gridTop.current, animated: true });
            }}
          />
          <Text
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.caption, { color: j.soft }]}
          >
            {t.skyCaption}
          </Text>
        </Card>
      </View>
      {journey}
    </>,
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { gap: 14 },
  pad: { paddingHorizontal: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: { flex: 1, minWidth: 0 },
  title: { fontFamily: "Fraunces-SemiBold", fontSize: 22, lineHeight: 28 },
  subtitle: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
  journey: { gap: 18, paddingTop: 4 },
  skyCard: { padding: 12, gap: 10, alignItems: "center" },
  caption: {
    fontFamily: "Inter-Regular",
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center",
  },
});
