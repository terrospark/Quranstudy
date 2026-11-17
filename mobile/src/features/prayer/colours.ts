export type HsbColour = { h: number; s: number; b: number };
export type PrayerColourSlot = 'accent' | 'highlight' | 'text';
export type PrayerColours = Record<PrayerColourSlot, HsbColour | null>;

const clamp = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;

export function clampHsb(colour: HsbColour): HsbColour {
  return {
    h: clamp(colour.h, 0, 360),
    s: clamp(colour.s, 0, 1),
    b: clamp(colour.b, 0, 1),
  };
}

export function hsbToHex(colour: HsbColour): string {
  const { h: rawHue, s, b } = clampHsb(colour);
  const h = rawHue === 360 ? 0 : rawHue;
  const chroma = b * s;
  const segment = h / 60;
  const x = chroma * (1 - Math.abs((segment % 2) - 1));
  const [r, g, blue] = segment < 1
    ? [chroma, x, 0]
    : segment < 2
      ? [x, chroma, 0]
      : segment < 3
        ? [0, chroma, x]
        : segment < 4
          ? [0, x, chroma]
          : segment < 5
            ? [x, 0, chroma]
            : [chroma, 0, x];
  const m = b - chroma;
  return `#${[r, g, blue].map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0')).join('')}`;
}

function linearChannel(channel: number): number {
  const srgb = channel / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Invalid hex colour: ${hex}`);
  const value = match[1];
  const red = linearChannel(parseInt(value.slice(0, 2), 16));
  const green = linearChannel(parseInt(value.slice(2, 4), 16));
  const blue = linearChannel(parseInt(value.slice(4, 6), 16));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const a = luminance(hexA);
  const b = luminance(hexB);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function hexToHsb(hex: string): HsbColour {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Invalid hex colour: ${hex}`);
  const value = match[1];
  const r = parseInt(value.slice(0, 2), 16) / 255;
  const g = parseInt(value.slice(2, 4), 16) / 255;
  const blue = parseInt(value.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, blue);
  const min = Math.min(r, g, blue);
  const delta = max - min;
  const hue = delta === 0
    ? 0
    : max === r
      ? 60 * (((g - blue) / delta) % 6)
      : max === g
        ? 60 * ((blue - r) / delta + 2)
        : 60 * ((r - g) / delta + 4);
  return {
    h: (hue + 360) % 360,
    s: max === 0 ? 0 : delta / max,
    b: max,
  };
}

export function resolvePrayerColours(
  custom: PrayerColours,
  themeColours: Record<PrayerColourSlot, string>,
): Record<PrayerColourSlot, string> {
  return {
    accent: custom.accent ? hsbToHex(custom.accent) : themeColours.accent,
    highlight: custom.highlight ? hsbToHex(custom.highlight) : themeColours.highlight,
    text: custom.text ? hsbToHex(custom.text) : themeColours.text,
  };
}
