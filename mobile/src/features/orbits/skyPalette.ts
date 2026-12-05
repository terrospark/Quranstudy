import { blend, withAlpha } from "../../theme/contrast";
import type { DayBand, Jariya } from "../../theme/palettes";
import type { PrayerName } from "../prayer/times";

/** Every colour the Memorize sky uses, taken from the learner's theme and accent. */
export interface SkyPalette {
  dark: boolean;
  /** Page colour at the edges, and the sky's centre colour for each prayer period. */
  base: string;
  glow: Record<PrayerName, string>;
  ink: string;
  soft: string;
  /** Fresh lights, due rings, the centre and finished steps: the theme's gold (or the chosen accent). */
  gold: string;
  goldSoft: string;
  /** Lights that are fading: the theme's accent. */
  cool: string;
  star: string;
  starOpacity: number;
  ring: string;
  core: string;
  panel: string;
  panelEdge: string;
  chip: string;
  chipEdge: string;
  line: string;
  button: string;
  buttonInk: string;
}

const BAND: Record<PrayerName, DayBand> = {
  Fajr: "afterFajr",
  Dhuhr: "midday",
  Asr: "midday",
  Maghrib: "maghrib",
  Isha: "night",
};

/** Colours from the theme are #RRGGBB except a few glass tokens; anything else falls back. */
const solid = (c: string, fallback: string) =>
  /^#[0-9a-f]{6}$/i.test(c) ? c : fallback;

export function skyPalette(j: Jariya): SkyPalette {
  const bg = solid(j.bg, j.dark ? "#0D1230" : "#F5F2EA");
  const ink = solid(j.ink, j.dark ? "#F1F2F8" : "#14202D");
  const gold = solid(j.gold, j.dark ? "#E0B458" : "#9A701E");
  const cool = solid(j.accent, ink);
  const card = solid(j.card, bg);
  const base = j.dark ? blend(withAlpha("#000000", 0.45), bg) : bg;
  const glow = Object.fromEntries(
    (Object.keys(BAND) as PrayerName[]).map((p) => {
      const tint = solid(j.sky[BAND[p]], bg);
      // In dark themes the period colour shows strongly; in light ones it stays a wash behind the text.
      return [p, j.dark ? tint : blend(withAlpha(tint, 0.7), bg)];
    }),
  ) as Record<PrayerName, string>;
  return {
    dark: j.dark,
    base,
    glow,
    ink,
    soft: solid(j.soft, ink),
    gold,
    goldSoft: blend(withAlpha(j.dark ? "#FFFFFF" : bg, 0.45), gold),
    cool,
    star: j.dark ? "#FFFFFF" : cool,
    starOpacity: j.dark ? 1 : 0.7,
    // Light pages need stronger lines: thin rings vanish against cream.
    ring: withAlpha(ink, j.dark ? 0.12 : 0.24),
    core: j.dark ? "#FFF6DF" : blend(withAlpha("#FFFFFF", 0.55), gold),
    panel: withAlpha(card, j.dark ? 0.86 : 0.92),
    panelEdge: withAlpha(ink, j.dark ? 0.16 : 0.1),
    chip: withAlpha(ink, j.dark ? 0.06 : 0.04),
    chipEdge: withAlpha(ink, j.dark ? 0.22 : 0.16),
    line: withAlpha(ink, 0.15),
    button: j.buttonFill,
    buttonInk: j.buttonInk,
  };
}
