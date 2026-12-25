type Rgba = { r: number; g: number; b: number; a: number };

function parse(color: string): Rgba {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  const m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(color);
  if (!m) throw new Error(`Unsupported colour: ${color}`);
  return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
}

const toHex = (n: number) => Math.round(n).toString(16).padStart(2, '0').toUpperCase();

/** Alpha-composites `top` over the opaque `bottom`; returns #RRGGBB. */
export function blend(top: string, bottom: string): string {
  const t = parse(top);
  const b = parse(bottom);
  const mix = (x: number, y: number) => x * t.a + y * (1 - t.a);
  return `#${toHex(mix(t.r, b.r))}${toHex(mix(t.g, b.g))}${toHex(mix(t.b, b.b))}`;
}

function luminance(hex: string): number {
  const { r, g, b } = parse(hex);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** WCAG contrast ratio. Translucent inputs are blended over the other colour first. */
export function contrast(a: string, b: string): number {
  const fa = blend(a, b);
  const fb = blend(b, fa);
  const la = luminance(fa);
  const lb = luminance(fb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** `color` (#RRGGBB) at the given opacity, as rgba(). */
export function withAlpha(color: string, alpha: number): string {
  const { r, g, b } = parse(color);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** White or black, whichever reads better on `fill`; white wherever it passes. */
export function inkOn(fill: string): string {
  const white = contrast('#FFFFFF', fill);
  return white >= 4.5 || white >= contrast('#000000', fill) ? '#FFFFFF' : '#000000';
}
