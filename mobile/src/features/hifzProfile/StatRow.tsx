import { StyleSheet, View } from "react-native";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SkyPanel, useSky } from "../orbits/SkyPage";

/** Four counts in one panel: ayat and surahs memorized, whole juz, and days with practice. */
export function StatRow({
  ayat,
  surahs,
  juz,
  days,
}: {
  ayat: number;
  surahs: number;
  juz: number;
  days: number;
}) {
  const sky = useSky();
  const stats = [
    [ayat, copy.profileStatAyat],
    [surahs, copy.profileStatSurahs],
    [juz, copy.profileStatJuz],
    [days, copy.profileStatDays],
  ] as const;
  return (
    <SkyPanel sky={sky} style={styles.row}>
      {stats.map(([n, label], i) => (
        <View
          key={label}
          accessible
          accessibilityLabel={`${n} ${label}`}
          style={[
            styles.stat,
            i < stats.length - 1 && {
              borderRightWidth: StyleSheet.hairlineWidth,
              borderColor: sky.line,
            },
          ]}
        >
          <Text
            style={[styles.value, { color: sky.ink }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {String(n)}
          </Text>
          <Text
            style={[styles.label, { color: sky.soft }]}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
          >
            {label}
          </Text>
        </View>
      ))}
    </SkyPanel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", paddingVertical: 14, paddingHorizontal: 0 },
  stat: { flex: 1, alignItems: "center" },
  value: {
    fontFamily: "Inter-SemiBold",
    fontSize: 21,
    lineHeight: 26,
    fontVariant: ["tabular-nums"],
  },
  label: {
    fontFamily: "Inter-Regular",
    fontSize: 11.5,
    lineHeight: 15,
    marginTop: 2,
  },
});
