import { ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle, Polygon } from "react-native-svg";
import type { HifzProfile } from "../../api/types";
import { copy } from "../../copy";
import { MAX_FONT_SCALE } from "../../theme/type";
import { AccessibleText as Text } from "../../ui/AccessibleText";
import { SKY_GUTTER, SkySection, useSky } from "../orbits/SkyPage";
import { hijriMonthLabel } from "./hijriMonth";

type Item = HifzProfile["milestones"][number];
type Kind = "done" | "next" | "locked";

/** The number stamped in a milestone's seal. */
const SEAL: Record<string, number> = {
  first_surah: 1,
  al_fatihah: 1,
  ayat_100: 100,
  al_mulk: 67,
  juz_amma: 30,
  ayat_1000: 1000,
  juz_tabarak: 29,
  hafiz: 114,
};

const juzNumber = (key: string) =>
  key.startsWith("juz_") ? Number(key.slice(4)) : 0;
const nameOf = (m: Item) => {
  const n = juzNumber(m.key);
  return copy.profileMilestoneName(
    Number.isFinite(n) && n > 0 ? "juz" : m.key,
    n,
  );
};
const sealNumber = (m: Item) => SEAL[m.key] ?? juzNumber(m.key);

const SEAL_POINTS = Array.from({ length: 16 }, (_, i) => {
  const r = i % 2 ? 24 : 27;
  const a = (i * Math.PI) / 8;
  return `${(28 + r * Math.cos(a)).toFixed(2)},${(28 + r * Math.sin(a)).toFixed(2)}`;
}).join(" ");

function Seal({ kind, label }: { kind: Kind; label: number }) {
  const sky = useSky();
  const stroke = kind === "locked" ? sky.soft : sky.gold;
  return (
    <View style={styles.seal}>
      <Svg
        width={56}
        height={56}
        viewBox="0 0 56 56"
        style={StyleSheet.absoluteFill}
      >
        <Polygon
          points={SEAL_POINTS}
          fill={kind === "locked" ? sky.chip : sky.goldSoft}
          stroke={stroke}
          strokeWidth={1.2}
          strokeDasharray={kind === "next" ? "3 3" : undefined}
        />
        <Circle
          cx={28}
          cy={28}
          r={15}
          fill="none"
          stroke={stroke}
          strokeWidth={1}
        />
      </Svg>
      <Text
        style={[styles.sealText, { color: stroke }]}
        maxFontSizeMultiplier={1}
      >
        {String(label)}
      </Text>
    </View>
  );
}

/** Milestones in a horizontal row: earned ones dated, the next one counted, the rest with what is left. */
export function Milestones({ items }: { items: Item[] }) {
  const sky = useSky();
  const earned = items.filter((m) => m.earnedAt !== null).length;
  const next = items.findIndex((m) => m.earnedAt === null);
  return (
    <View>
      <SkySection
        label={copy.profileMilestones}
        note={copy.profileMilestonesNote(earned, items.length)}
        sky={sky}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={styles.scroller}
      >
        {items.map((m, i) => {
          const kind: Kind =
            m.earnedAt !== null ? "done" : i === next ? "next" : "locked";
          const state =
            kind === "done"
              ? (hijriMonthLabel(m.earnedAt!) ?? copy.profileMilestoneEarned)
              : kind === "next"
                ? copy.profileMilestoneHave(m.have, m.need)
                : copy.profileMilestoneToGo(Math.max(0, m.need - m.have));
          const name = nameOf(m);
          return (
            <View
              key={m.key}
              testID={kind === "next" ? "milestone-next" : `milestone-${m.key}`}
              accessible
              accessibilityLabel={copy.profileMilestoneSpoken(name, state)}
              style={[
                styles.badge,
                {
                  backgroundColor: sky.panel,
                  borderColor: kind === "next" ? sky.gold : sky.panelEdge,
                },
                kind === "locked" && styles.locked,
              ]}
            >
              <Seal kind={kind} label={sealNumber(m)} />
              <Text
                style={[styles.name, { color: sky.ink }]}
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
              >
                {name}
              </Text>
              <Text
                style={[styles.state, { color: sky.soft }]}
                numberOfLines={2}
                maxFontSizeMultiplier={MAX_FONT_SCALE}
              >
                {state}
              </Text>
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  scroller: { marginHorizontal: -SKY_GUTTER },
  row: { gap: 12, paddingHorizontal: SKY_GUTTER, paddingBottom: 6 },
  badge: {
    width: 116,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: "center",
  },
  locked: { opacity: 0.7 },
  seal: {
    width: 56,
    height: 56,
    alignItems: "center",
    justifyContent: "center",
  },
  sealText: { fontFamily: "Inter-SemiBold", fontSize: 12, lineHeight: 16 },
  name: {
    fontFamily: "Inter-SemiBold",
    fontSize: 13.5,
    lineHeight: 18,
    marginTop: 8,
    textAlign: "center",
  },
  state: {
    fontFamily: "Inter-Regular",
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
    textAlign: "center",
  },
});
