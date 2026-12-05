import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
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
import { TargetPath } from "../../features/hifzProfile/TargetPath";
import { SkyPage, SkyPanel, useSky } from "../../features/orbits/SkyPage";
import { JUZ_STARTS, VERSE_COUNTS } from "../../features/progress/quranIndex";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { ErrorCard } from "../../ui/ErrorCard";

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

/** Your journey: the learner's hifz as a profile, from the juz ring down to each surah. */
export function HifzProfileScreen() {
  const sky = useSky();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();
  const [now] = useState(() => new Date());
  const grid = monthGrid(now);
  const profile = useHifzProfile(learnerId, grid);
  const today = todayIso(now);

  const page = (children: React.ReactNode) => (
    <SkyPage
      eyebrow={copy.skyEyebrowProfile}
      title={copy.yourMemorizing}
      onClose={leave}
      testID="hifz-profile"
    >
      {children}
    </SkyPage>
  );

  if (!me.data && me.error)
    return page(
      <ErrorCard error={me.error} onRetry={() => void me.refetch()} />,
    );
  if (me.data && !learnerId) {
    return page(
      <SkyPanel sky={sky}>
        <Text
          style={[styles.caption, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.learnAddProfile}
        </Text>
      </SkyPanel>,
    );
  }
  if (
    !learnerId ||
    (!summary.data && !summary.error) ||
    (!profile.data && !profile.error)
  )
    return page(<Loading />);
  const failed = summary.error ?? profile.error;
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
  const name =
    me.data?.learners.find((l) => l.id === learnerId)?.displayName ?? "";
  const wholeJuz = juzShares(s).filter((j) => j.held >= 1).length;
  const wholeSurahs = p.chapters.filter(
    (c) => c.memorized >= (VERSE_COUNTS[c.chapter - 1] ?? Infinity),
  ).length;
  const list = chapters.data ?? [];
  const names = Object.fromEntries(list.map((c) => [c.id, c.nameSimple]));

  return page(
    <View style={styles.stack}>
      <ProfileHeader
        name={name}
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
      <TargetPath learnerId={learnerId} />
      <SurahTabs chapters={p.chapters} list={list} today={today} />
    </View>,
  );
}

const styles = StyleSheet.create({
  stack: { gap: 18, paddingBottom: 24 },
  caption: {
    fontFamily: "Inter-Regular",
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
});
