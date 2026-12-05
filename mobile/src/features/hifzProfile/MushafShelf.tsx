import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Chapter, HifzSummary } from "../../api/types";
import { copy } from "../../copy";
import { haptics } from "../../haptics";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyPanel, useSky } from "../orbits/SkyPage";
import { JUZ_SIZES, JUZ_STARTS, VERSE_COUNTS } from "../progress/quranIndex";
import { juzShares } from "./ProfileHeader";

const ROWS = [
  Array.from({ length: 15 }, (_, i) => i + 1),
  Array.from({ length: 15 }, (_, i) => i + 16),
];

/** The surahs that have ayat in juz `j` (1-based), in order. */
export function surahsInJuz(j: number): number[] {
  const first = JUZ_STARTS[j - 1]![0];
  const next = JUZ_STARTS[j];
  const last = next ? (next[1] === 1 ? next[0] - 1 : next[0]) : 114;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

const ALL_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

/** The juz being worked in: the last one started but not whole, else Juz ʿAmma. */
function workingJuz(shares: { held: number; learning: number }[]): number {
  for (let j = 30; j >= 1; j--) {
    const s = shares[j - 1]!;
    if (s.held < 1 && s.held + s.learning > 0) return j;
  }
  return 30;
}

/**
 * The 30 juz as spines on a two-shelf bookcase, each filled by what is memorized.
 * The first tap names a juz; a second tap on it opens it. Below the shelf, every surah of the juz
 * (or of the whole Quran) is a link straight to that surah.
 */
export function MushafShelf({
  summary,
  onOpenJuz,
  chapters,
  onOpenSurah,
}: {
  summary: HifzSummary;
  onOpenJuz: (juz: number) => void;
  chapters: Chapter[];
  onOpenSurah: (surah: number) => void;
}) {
  const sky = useSky();
  const [picked, setPicked] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const shares = juzShares(summary);
  const have = (j: number) =>
    Math.min(summary.juzs[j]?.memorized ?? 0, JUZ_SIZES[j - 1]!);
  const whole = shares.filter((s) => s.held >= 1).length;
  const listJuz = picked ?? workingJuz(shares);
  const surahs = all ? ALL_SURAHS : surahsInJuz(listJuz);
  const nameOf = (id: number) =>
    chapters.find((c) => c.id === id)?.nameSimple ?? copy.orbitsSurah(id);

  const tap = (j: number) => {
    void haptics.select();
    if (picked === j) onOpenJuz(j);
    else {
      setPicked(j);
      setAll(false);
    }
  };

  return (
    <SkyPanel sky={sky} style={styles.panel}>
      {ROWS.map((row, r) => (
        <View key={r}>
          <View style={styles.spines}>
            {row.map((j) => {
              const s = shares[j - 1]!;
              const full = s.held >= 1;
              return (
                <Pressable
                  key={j}
                  testID={`juz-${j}`}
                  accessibilityRole="button"
                  accessibilityLabel={copy.profileShelfSpine(
                    j,
                    have(j),
                    JUZ_SIZES[j - 1]!,
                  )}
                  accessibilityState={{ selected: picked === j }}
                  onPress={() => tap(j)}
                  style={[
                    styles.spine,
                    {
                      backgroundColor: sky.chip,
                      borderColor: picked === j ? sky.cool : sky.chipEdge,
                    },
                    picked === j && styles.picked,
                  ]}
                >
                  <View
                    style={[
                      styles.fill,
                      { height: `${s.held * 100}%`, backgroundColor: sky.gold },
                    ]}
                  />
                  {s.learning > 0 ? (
                    <View
                      style={[
                        styles.fill,
                        {
                          bottom: `${s.held * 100}%`,
                          height: `${s.learning * 100}%`,
                          backgroundColor: sky.cool,
                          opacity: 0.6,
                        },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.number,
                      { color: full ? sky.base : sky.soft },
                    ]}
                    maxFontSizeMultiplier={1.2}
                    importantForAccessibility="no"
                  >
                    {String(j)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.plank, { backgroundColor: sky.line }]} />
        </View>
      ))}
      <View style={styles.note}>
        <Text
          style={[styles.noteText, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          accessibilityLiveRegion="polite"
        >
          {picked === null
            ? copy.profileShelfHint
            : copy.profileShelfCaption(
                picked,
                have(picked),
                JUZ_SIZES[picked - 1]!,
              )}
        </Text>
        <Text
          style={[styles.noteText, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.profileShelfToGo(30 - whole)}
        </Text>
      </View>
      <View style={styles.listHead}>
        <Text
          style={[styles.listTitle, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {(all
            ? copy.profileShelfAll
            : `${copy.profileJuzName(listJuz)} · ${copy.profileShelfSurahs}`
          ).toUpperCase()}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAll((a) => !a)}
          hitSlop={8}
          style={[
            styles.toggle,
            { borderColor: sky.chipEdge, backgroundColor: sky.chip },
          ]}
        >
          <Text
            style={[styles.toggleText, { color: sky.ink }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {all ? copy.profileShelfThisJuz : copy.profileShelfAll}
          </Text>
        </Pressable>
      </View>
      <View style={styles.surahs}>
        {surahs.map((id) => {
          const total = VERSE_COUNTS[id - 1] ?? 1;
          const c = summary.chapters[id];
          const held = Math.min(c?.memorized ?? 0, total);
          const learning = Math.min(c?.learning ?? 0, total - held);
          const name = nameOf(id);
          return (
            <Pressable
              key={id}
              testID={`shelf-surah-${id}`}
              accessibilityRole="link"
              accessibilityLabel={copy.profileShelfSurah(name, held, total)}
              onPress={() => onOpenSurah(id)}
              style={({ pressed }) => [
                styles.book,
                {
                  backgroundColor: sky.chip,
                  borderColor: held >= total ? sky.gold : sky.chipEdge,
                  opacity: pressed ? 0.7 : 1,
                },
              ]}
            >
              <Text
                style={[styles.bookNo, { color: sky.soft }]}
                maxFontSizeMultiplier={1.2}
                importantForAccessibility="no"
              >
                {String(id)}
              </Text>
              <Text
                style={[styles.bookName, { color: sky.ink }]}
                numberOfLines={1}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
                importantForAccessibility="no"
              >
                {name}
              </Text>
              <View style={[styles.bar, { backgroundColor: sky.line }]}>
                <View
                  style={{
                    flex: held,
                    backgroundColor: sky.gold,
                  }}
                />
                <View style={{ flex: learning, backgroundColor: sky.cool }} />
                <View style={{ flex: total - held - learning }} />
              </View>
            </Pressable>
          );
        })}
      </View>
    </SkyPanel>
  );
}

const styles = StyleSheet.create({
  panel: { paddingHorizontal: 12, paddingTop: 14, paddingBottom: 12 },
  spines: { flexDirection: "row", gap: 4 },
  spine: {
    flex: 1,
    height: 58,
    borderRadius: 3,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: "hidden",
    justifyContent: "flex-end",
  },
  picked: { borderWidth: 2 },
  fill: { position: "absolute", left: 0, right: 0, bottom: 0 },
  number: {
    fontFamily: "Inter-SemiBold",
    fontSize: 9,
    lineHeight: 12,
    textAlign: "center",
    marginBottom: 3,
  },
  plank: { height: 6, borderRadius: 3, marginTop: 3, marginBottom: 10 },
  note: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
  listHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 16,
    marginBottom: 10,
  },
  listTitle: {
    fontFamily: "Inter-SemiBold",
    fontSize: 11,
    letterSpacing: 1.1,
    flexShrink: 1,
  },
  toggle: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  toggleText: { fontFamily: "Inter-Regular", fontSize: 12.5 },
  surahs: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  book: {
    flexBasis: "47%",
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bookNo: { fontFamily: "Inter-SemiBold", fontSize: 11, minWidth: 20 },
  bookName: { fontFamily: "Inter-Regular", fontSize: 13.5, flex: 1 },
  bar: {
    flexBasis: "100%",
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
    flexDirection: "row",
  },
  noteText: {
    fontFamily: "Inter-Regular",
    fontSize: 12.5,
    lineHeight: 17,
    flexShrink: 1,
  },
});
