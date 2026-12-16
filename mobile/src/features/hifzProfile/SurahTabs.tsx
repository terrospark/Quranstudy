import { router } from "../../navigation/router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import type { Chapter, HifzProfile } from "../../api/types";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyButton, SkyPanel, SkySection, useSky } from "../orbits/SkyPage";

type Tab = "learning" | "memorized" | "fading";
type Row = HifzProfile["chapters"][number];

const FIRST = 40;
const FAINT = 0.12;
const DAY_MS = 86_400_000;

const dayOf = (iso: string) => Date.parse(`${iso.slice(0, 10)}T12:00:00Z`);

/** Whole days between a review and today, or null when there is no usable date. */
function daysSince(
  lastReviewedAt: string | null,
  today: string,
): number | null {
  if (!lastReviewedAt) return null;
  const n = Math.round((dayOf(today) - dayOf(lastReviewedAt)) / DAY_MS);
  return Number.isFinite(n) ? Math.max(0, n) : null;
}

/** How fresh a surah is: 1 when revised today, fading to 0.12 at two weeks or never. */
export function freshness(
  lastReviewedAt: string | null,
  today: string,
): number {
  const d = daysSince(lastReviewedAt, today);
  if (d === null) return FAINT;
  return Math.max(FAINT, 1 - d / 14);
}

/** A moon lit by freshness: full when revised today, a sliver when long unrevised. */
function FreshMoon({ f }: { f: number }) {
  const sky = useSky();
  const rx = Math.abs(1 - 2 * f) * 13;
  const lit = Number.isFinite(rx)
    ? `M15 2 A13 13 0 0 1 15 28 A${rx} 13 0 0 ${f > 0.5 ? 1 : 0} 15 2`
    : "M0 0";
  return (
    <Svg width={30} height={30} viewBox="0 0 30 30">
      <Circle cx={15} cy={15} r={13} fill={sky.chip} stroke={sky.line} />
      {f >= 1 ? (
        <Circle cx={15} cy={15} r={13} fill={sky.gold} />
      ) : (
        <Path d={lit} fill={sky.gold} />
      )}
    </Svg>
  );
}

function revisedText(lastReviewedAt: string | null, today: string): string {
  const d = daysSince(lastReviewedAt, today);
  if (d === null) return copy.hifzTestNotRevised;
  return d === 0 ? copy.hifzTestRevisedToday : copy.hifzTestLastRevised(d);
}

/** The learner's surahs in three tabs, Learning, Memorized and Fading, each with a moon of freshness. */
export function SurahTabs({
  chapters,
  list,
  today,
}: {
  chapters: HifzProfile["chapters"];
  list: Chapter[];
  today: string;
}) {
  const sky = useSky();
  const [tab, setTab] = useState<Tab>("memorized");
  const [all, setAll] = useState(false);
  const byId = new Map(list.map((c) => [c.id, c]));
  const desc = (a: Row, b: Row) => b.chapter - a.chapter;
  const rows: Record<Tab, Row[]> = {
    learning: chapters.filter((c) => c.learning > 0).sort(desc),
    memorized: chapters.filter((c) => c.memorized > 0).sort(desc),
    fading: chapters.filter((c) => c.strength === "revise").sort(desc),
  };
  const tabs: { key: Tab; label: string }[] = [
    { key: "learning", label: copy.profileTabLearning(rows.learning.length) },
    {
      key: "memorized",
      label: copy.profileTabMemorized(rows.memorized.length),
    },
    { key: "fading", label: copy.profileTabFading(rows.fading.length) },
  ];
  const shown = all ? rows[tab] : rows[tab].slice(0, FIRST);
  const rest = rows[tab].length - shown.length;

  return (
    <View>
      <SkySection label={copy.profileSurahs} sky={sky} />
      <View
        accessibilityRole="tablist"
        style={[
          styles.seg,
          { backgroundColor: sky.chip, borderColor: sky.chipEdge },
        ]}
      >
        {tabs.map((t) => {
          const on = t.key === tab;
          return (
            <Pressable
              key={t.key}
              testID={`tab-${t.key}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              onPress={() => {
                setTab(t.key);
                setAll(false);
              }}
              style={[
                styles.tab,
                on && {
                  backgroundColor: sky.panel,
                  borderColor: sky.panelEdge,
                },
              ]}
            >
              <Text
                style={[styles.tabText, { color: on ? sky.ink : sky.soft }]}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
              >
                {t.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <SkyPanel sky={sky} style={styles.panel}>
        {shown.length === 0 ? (
          <Text
            testID="surahs-empty"
            style={[styles.empty, { color: sky.soft }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {copy.profileSurahsEmpty}
          </Text>
        ) : (
          shown.map((r, i) => {
            const ch = byId.get(r.chapter);
            const name = ch?.nameSimple ?? copy.surahNumber(r.chapter);
            const total = ch?.versesCount ?? 0;
            const have =
              tab === "learning" ? r.memorized + r.learning : r.memorized;
            const amount =
              total > 0 ? copy.ofAyat(Math.min(have, total), total) : null;
            const sub = [amount, revisedText(r.lastReviewedAt, today)]
              .filter(Boolean)
              .join(" · ");
            return (
              <Pressable
                key={r.chapter}
                testID={`surah-${r.chapter}`}
                accessibilityRole="link"
                accessibilityLabel={`${copy.profileSurahRow(r.chapter, name)}, ${sub}`}
                onPress={() => router.push(`/memorize/surah/${r.chapter}`)}
                style={[
                  styles.row,
                  i < shown.length - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderColor: sky.line,
                  },
                ]}
              >
                <FreshMoon f={freshness(r.lastReviewedAt, today)} />
                <View style={styles.mid}>
                  <Text
                    style={[styles.name, { color: sky.ink }]}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                    numberOfLines={1}
                  >
                    {copy.profileSurahRow(r.chapter, name)}
                  </Text>
                  <Text
                    style={[styles.sub, { color: sky.soft }]}
                    maxFontSizeMultiplier={MAX_FONT_SCALE}
                  >
                    {sub}
                  </Text>
                </View>
                {ch ? (
                  <Text
                    style={[styles.arabic, { color: sky.gold }]}
                    maxFontSizeMultiplier={1.4}
                    importantForAccessibility="no"
                  >
                    {ch.nameArabic}
                  </Text>
                ) : null}
              </Pressable>
            );
          })
        )}
        {rest > 0 ? (
          <Pressable
            testID="show-all"
            accessibilityRole="button"
            onPress={() => setAll(true)}
            style={styles.more}
          >
            <Text
              style={[styles.moreText, { color: sky.ink }]}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
            >
              {copy.profileShowAll(rest)}
            </Text>
          </Pressable>
        ) : null}
        {tab === "fading" && rows.fading.length > 0 ? (
          <View style={styles.cta}>
            <SkyButton
              testID="revise-now"
              label={copy.profileReviseNow}
              onPress={() => router.push("/review")}
              sky={sky}
            />
          </View>
        ) : null}
      </SkyPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  seg: {
    flexDirection: "row",
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 3,
    marginBottom: 10,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  tabText: {
    fontFamily: "Inter-SemiBold",
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: "center",
  },
  panel: { paddingVertical: 4 },
  empty: {
    fontFamily: "Inter-Regular",
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 12,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingVertical: 8,
  },
  mid: { flex: 1, minWidth: 0 },
  name: { fontFamily: "Inter-SemiBold", fontSize: 15, lineHeight: 20 },
  sub: {
    fontFamily: "Inter-Regular",
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  arabic: { fontFamily: "AmiriQuran", fontSize: 19, lineHeight: 30 },
  more: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  moreText: { fontFamily: "Inter-SemiBold", fontSize: 14, lineHeight: 19 },
  cta: { paddingTop: 8, paddingBottom: 8 },
});
