import { StyleSheet, View } from "react-native";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyPanel, SkySection, useSky } from "../orbits/SkyPage";
import type { MonthGrid } from "./hijriMonth";

/** Saturday first, as the week is counted around Jumuʿah. weekdayShort takes 0 = Sunday. */
const WEEK = [6, 0, 1, 2, 3, 4, 5];

type Level = 0 | 1 | 2;
const levelOf = (ayat: number | undefined): Level =>
  !ayat || ayat <= 0 ? 0 : ayat < 10 ? 1 : 2;
const levelName = (l: Level) =>
  [copy.profileDayNone, copy.profileDayLittle, copy.profileDayFull][l]!;

/** This month as a grid of days, each filled by how many ayat were practised. */
export function MonthCalendar({
  grid,
  days,
  today,
}: {
  grid: MonthGrid;
  days: Record<string, number>;
  today: string;
}) {
  const sky = useSky();
  const practised = grid.days.filter((d) => levelOf(days[d.date]) > 0).length;
  const cells: ({ date: string; label: number } | null)[] = [
    ...Array(grid.leading).fill(null),
    ...grid.days,
  ];
  while (cells.length % 7) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) =>
    cells.slice(r * 7, r * 7 + 7),
  );

  const fill = (l: Level) =>
    l === 0 ? sky.chip : l === 1 ? sky.goldSoft : sky.gold;
  const ink = (l: Level) => (l === 2 ? sky.base : l === 1 ? sky.ink : sky.soft);

  return (
    <View>
      <SkySection
        label={grid.title}
        note={copy.profileMonthDays(practised)}
        sky={sky}
      />
      <SkyPanel sky={sky}>
        <View style={styles.week}>
          {WEEK.map((d) => (
            <Text
              key={d}
              style={[styles.weekday, { color: sky.soft }]}
              maxFontSizeMultiplier={1.3}
              importantForAccessibility="no"
            >
              {copy.weekdayShort(d).slice(0, 2)}
            </Text>
          ))}
        </View>
        {rows.map((row, r) => (
          <View key={r} style={styles.week}>
            {row.map((cell, c) => {
              if (!cell) return <View key={c} style={styles.cell} />;
              const l = levelOf(days[cell.date]);
              const isToday = cell.date === today;
              return (
                <View key={c} style={styles.cell}>
                  <View
                    testID={`day-${cell.date}`}
                    accessible
                    accessibilityLabel={copy.profileDaySpoken(
                      String(cell.label),
                      levelName(l),
                    )}
                    accessibilityState={{ selected: isToday }}
                    style={[
                      styles.day,
                      { backgroundColor: fill(l) },
                      isToday && { borderWidth: 2, borderColor: sky.cool },
                      l === 2 &&
                        sky.dark && {
                          shadowColor: sky.gold,
                          shadowOpacity: 0.6,
                          shadowRadius: 6,
                          shadowOffset: { width: 0, height: 0 },
                        },
                    ]}
                  >
                    <Text
                      style={[styles.dayText, { color: ink(l) }]}
                      maxFontSizeMultiplier={1.2}
                    >
                      {String(cell.label)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ))}
        <View style={styles.legend}>
          {([0, 1, 2] as Level[]).map((l) => (
            <View key={l} style={styles.key}>
              <View style={[styles.dot, { backgroundColor: fill(l) }]} />
              <Text
                style={[styles.keyText, { color: sky.soft }]}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
              >
                {levelName(l)}
              </Text>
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
      </SkyPanel>
    </View>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: "row" },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter-SemiBold",
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 6,
  },
  cell: { flex: 1, aspectRatio: 1, padding: 3 },
  day: {
    flex: 1,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: {
    fontFamily: "Inter-Regular",
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ["tabular-nums"],
  },
  legend: { flexDirection: "row", flexWrap: "wrap", gap: 14, marginTop: 10 },
  key: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  keyText: { fontFamily: "Inter-Regular", fontSize: 12, lineHeight: 16 },
  empty: {
    fontFamily: "Inter-Regular",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 10,
  },
});
