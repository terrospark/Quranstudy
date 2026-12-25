import type { Trim } from "../../theme/dye";
import { blend, withAlpha } from "../../theme/contrast";
import { palette, type DayBand, type Jariya } from "../../theme/palettes";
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
  /** Multiplies each star's own faint opacity (0.15–0.5); above 1 lifts them on light pages. */
  starOpacity: number;
  ring: string;
  /** Opacity lost per ring going outwards, and what the outermost ring is left with. */
  ringFade: number;
  ringFloor: number;
  /** Least opacity of a surah's light, however faded its memory. */
  lightFloor: number;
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
    starOpacity: j.dark ? 1 : 1.6,
    // Light pages need much stronger marks: pale lines and lights vanish against cream.
    // There the ring is a solid colour, so its fade (strokeOpacity) is all that thins it.
    ring: j.dark ? withAlpha(ink, 0.12) : blend(withAlpha(ink, 0.42), base),
    ringFade: j.dark ? 0.15 : 0.1,
    ringFloor: 1 - 3 * (j.dark ? 0.15 : 0.1),
    lightFloor: j.dark ? 0.35 : 0.6,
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

/**
 * The colours the orbits themselves are drawn in. A light theme's sky is drawn as night, in the same
 * family's dark palette and the Learner's own colour, so every ring and light shows as it does in dark
 * mode while the rest of the page stays light.
 */
export function nightSky(j: Jariya, colour: string | null, trim: Trim | null = null): SkyPalette {
  if (j.dark) return skyPalette(j);
  return skyPalette(palette(j.family, true, j.highContrast, colour, trim));
}

export interface DomeStop {
  offset: number;
  color: string;
  opacity: number;
}

/**
 * On a light page the orbits sit in a dusk dome: a circle of evening sky, deepest at its heart and
 * fading into the page at its rim, so there is no hard edge.
 */
export function duskDome(night: SkyPalette, prayer: PrayerName): DomeStop[] {
  const heart = night.glow[prayer] ?? night.glow.Isha;
  return [
    { offset: 0, color: heart, opacity: 0.97 },
    { offset: 0.6, color: night.base, opacity: 0.92 },
    { offset: 0.84, color: night.base, opacity: 0.4 },
    { offset: 1, color: night.base, opacity: 0 },
  ];
}
