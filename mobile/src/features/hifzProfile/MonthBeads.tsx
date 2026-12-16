import { StyleSheet, View } from "react-native";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { useSky } from "../orbits/SkyPage";
import type { MonthGrid } from "./hijriMonth";

/** Days on one strand: a month of 29 or 30 days hangs as two strands, like a folded tasbih. */
const PER_STRAND = 15;

export type Bead = "full" | "little" | "none" | "ahead";

/** How a day's bead is drawn: by ayat practised, and days after today are not strung yet. */
export function beadOf(
  date: string,
  ayat: number | undefined,
  today: string,
): Bead {
  if (date > today) return "ahead";
  if (!ayat || ayat <= 0) return "none";
  return ayat < 10 ? "little" : "full";
}

/** This month's practice as beads on a thread: full gold for a full session, pale gold for a little. */
export function MonthBeads({
  grid,
  days,
  today,
}: {
  grid: MonthGrid;
  days: Record<string, number>;
  today: string;
}) {
  const sky = useSky();
  const beads = grid.days.map((d) => ({
    date: d.date,
    bead: beadOf(d.date, days[d.date], today),
  }));
  const practised = beads.filter(
    (b) => b.bead === "full" || b.bead === "little",
  ).length;
  const strands = [
    beads.slice(0, PER_STRAND),
    beads.slice(PER_STRAND, PER_STRAND * 2),
  ].filter((s) => s.length > 0);
  const note = copy.profileMonthDays(practised);

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <Text
          accessibilityRole="header"
          style={[styles.month, { color: sky.ink }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {grid.title}
        </Text>
        <Text
          style={[styles.note, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {note}
        </Text>
      </View>
      <View
        testID="month-beads"
        accessible
        accessibilityLabel={`${grid.title}, ${note}`}
        style={styles.strands}
      >
        {strands.map((strand, s) => (
          <View key={s} style={styles.strand}>
            <View
              style={[
                styles.thread,
                { backgroundColor: sky.line },
                // The thread stops at the last bead of a short second strand.
                strand.length < PER_STRAND && {
                  right: `${((PER_STRAND - strand.length) / (PER_STRAND - 1)) * 100}%`,
                },
              ]}
            />
            {Array.from({ length: PER_STRAND }, (_, i) => {
              const b = strand[i];
              if (!b) return <View key={i} style={styles.slot} />;
              const isToday = b.date === today;
              return (
                <View key={b.date} style={styles.slot}>
                  <View
                    testID={`bead-${b.date}`}
                    style={[
                      styles.bead,
                      b.bead === "full" && { backgroundColor: sky.gold },
                      b.bead === "little" && {
                        backgroundColor: sky.goldSoft,
                      },
                      b.bead === "none" && {
                        backgroundColor: sky.base,
                        borderWidth: 1.5,
                        borderColor: sky.line,
                      },
                      b.bead === "ahead" && [
                        styles.ahead,
                        { backgroundColor: sky.line },
                      ],
                      isToday && [styles.today, { borderColor: sky.ink }],
                    ]}
                  />
                </View>
              );
            })}
          </View>
        ))}
      </View>
      {practised === 0 ? (
        <Text
          testID="calendar-empty"
          style={[styles.empty, { color: sky.soft }]}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
        >
          {copy.profileCalendarEmpty}
        </Text>
      ) : null}
    </View>
  );
}

const BEAD = 14;

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  month: { fontFamily: "Fraunces-SemiBold", fontSize: 18, lineHeight: 24 },
  note: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
  strands: { gap: 10 },
  strand: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  thread: {
    position: "absolute",
    left: BEAD / 2,
    right: BEAD / 2,
    height: 1.5,
    borderRadius: 1,
  },
  slot: {
    width: BEAD + 4,
    height: BEAD + 8,
    alignItems: "center",
    justifyContent: "center",
  },
  bead: { width: BEAD, height: BEAD, borderRadius: BEAD / 2 },
  ahead: { width: 5, height: 5, borderRadius: 3 },
  today: {
    width: BEAD + 6,
    height: BEAD + 6,
    borderRadius: (BEAD + 6) / 2,
    borderWidth: 2,
  },
  empty: { fontFamily: "Inter-Regular", fontSize: 13, lineHeight: 18 },
});
