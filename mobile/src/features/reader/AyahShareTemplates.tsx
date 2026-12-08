import { type ReactNode, useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { copy } from '../../copy';
import { withAlpha } from '../../theme/contrast';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import type { MushafStyle } from './mushafStyles';

/** `classic` is the illuminated Mushaf frame the card has always had; the rest draw their own art. */
export type ShareTemplateId = 'classic' | 'mihrab' | 'girih' | 'manu' | 'sky' | 'sun' | 'zel' | 'edit' | 'plain' | 'ink';
export const SHARE_TEMPLATE_IDS: ShareTemplateId[] = ['classic', 'mihrab', 'girih', 'manu', 'sky', 'sun', 'zel', 'edit', 'plain', 'ink'];

export const SHARE_TEMPLATE_LABEL: Record<ShareTemplateId, () => string> = {
  classic: () => copy.shareTplClassic,
  mihrab: () => copy.shareTplMihrab,
  girih: () => copy.shareTplGirih,
  manu: () => copy.shareTplManuscript,
  sky: () => copy.shareTplSky,
  sun: () => copy.shareTplSunrise,
  zel: () => copy.shareTplZellige,
  edit: () => copy.shareTplEditorial,
  plain: () => copy.shareTplPlain,
  ink: () => copy.shareTplInk,
};

/** Templates that take their colours from the chosen Mushaf theme. The others have a palette of their own. */
export function shareTemplateUsesTheme(id: ShareTemplateId): boolean {
  return id === 'classic' || id === 'plain';
}

export interface SharePalette {
  /** Colour under the text (the arch for Mihrab, the paper elsewhere). Text contrast is measured against it. */
  bg: string;
  /** Ayah and meaning. */
  ink: string;
  /** Surah label, ayah marker and reference. */
  accent: string;
}

const FIXED: Record<Exclude<ShareTemplateId, 'classic' | 'plain'>, SharePalette> = {
  mihrab: { bg: '#0F4A3C', ink: '#F6F0DF', accent: '#E2C272' },
  girih: { bg: '#142257', ink: '#F4F1E6', accent: '#E2C272' },
  manu: { bg: '#EFE2C2', ink: '#2A2113', accent: '#7A5310' },
  sky: { bg: '#1B2466', ink: '#F3F1FA', accent: '#F4E3A6' },
  sun: { bg: '#F6D9C2', ink: '#2A1F3D', accent: '#84391D' },
  zel: { bg: '#FBF7EC', ink: '#14203F', accent: '#12366B' },
  edit: { bg: '#F4F1EA', ink: '#15171C', accent: '#A2371F' },
  ink: { bg: '#0B0B0D', ink: '#F5F5F2', accent: '#B9B9B4' },
};

export function sharePalette(id: ShareTemplateId, style: MushafStyle): SharePalette {
  if (id === 'classic' || id === 'plain') return { bg: style.page, ink: style.ink, accent: style.muted };
  return FIXED[id];
}

const GOLD = '#C9A24B';
const MANU_GOLD = '#B8862E';

function n(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** A pointed arch: straight sides, shoulders at `shoulder`, apex at `apex` (all in hundredths of the width). */
function archPath(w: number, h: number, side: number, shoulder: number, apex: number, foot: number): string {
  const u = w / 100;
  const bottom = Math.max(h - foot * u, (shoulder + 4) * u);
  const left = side * u;
  const right = w - left;
  const c1y = (shoulder - 14) * u;
  const c2x = 30 * u;
  const c2y = (apex + 9) * u;
  return [
    `M${n(left)} ${n(bottom)}`,
    `V${n(shoulder * u)}`,
    `C${n(left)} ${n(c1y)} ${n(c2x)} ${n(c2y)} ${n(w / 2)} ${n(apex * u)}`,
    `C${n(w - c2x)} ${n(c2y)} ${n(right)} ${n(c1y)} ${n(right)} ${n(shoulder * u)}`,
    `V${n(bottom)}Z`,
  ].join('');
}

/** A lattice of a square and a turned square (the eight-pointed star outline), tiled from the centre. */
function starLattice(w: number, h: number, tile: number): string {
  const k = tile / 40;
  const start = (centre: number) => (((centre - tile / 2) % tile) + tile) % tile - tile;
  let d = '';
  for (let y = start(h / 2); y < h; y += tile) {
    for (let x = start(w / 2); x < w; x += tile) {
      d += `M${n(x + 8 * k)} ${n(y + 8 * k)}h${n(24 * k)}v${n(24 * k)}h${n(-24 * k)}Z`;
      d += `M${n(x + 20 * k)} ${n(y + 3 * k)}l${n(17 * k)} ${n(17 * k)}l${n(-17 * k)} ${n(17 * k)}l${n(-17 * k)} ${n(-17 * k)}Z`;
    }
  }
  return d;
}

function diamond(cx: number, cy: number, r: number): string {
  return `M${n(cx)} ${n(cy - r)}L${n(cx + r)} ${n(cy)}L${n(cx)} ${n(cy + r)}L${n(cx - r)} ${n(cy)}Z`;
}

/** One row of diamonds of radius `r` (in 24ths of the tile), one per tile. */
function diamondRow(w: number, y: number, tile: number, r: number): string {
  let d = '';
  for (let x = 0; x < w; x += tile) d += diamond(x + tile / 2, y + tile / 2, (r * tile) / 24);
  return d;
}

/** Half discs sitting on the tile joints, along the top and bottom edge of a band. */
function studRow(w: number, y: number, tile: number): string {
  const r = tile / 8;
  let d = '';
  for (let x = 0; x <= w + tile; x += tile) {
    d += `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 0 0 ${n(2 * r)} 0Z`;
    d += `M${n(x - r)} ${n(y + tile)}a${n(r)} ${n(r)} 0 0 1 ${n(2 * r)} 0Z`;
  }
  return d;
}

/** Fixed star positions: [percent across, percent down, radius]. */
const STARS: [number, number, number][] = [
  [14, 12, 0.7], [32, 24, 0.55], [58, 9, 0.8], [8, 44, 0.55], [92, 52, 0.55], [78, 88, 0.7], [20, 92, 0.55], [46, 96, 0.55],
  [86, 30, 0.5], [5, 70, 0.6], [95, 76, 0.5], [66, 94, 0.6], [25, 5, 0.5], [45, 3, 0.5],
];

/**
 * The drawing behind a template, at any size: the full card, or a small preview in the chooser
 * (`mini` uses a tighter pattern so the idea still reads at 52 points). Every shape is computed
 * from the width and height, so a taller card gets more pattern rather than a stretched one.
 */
export function ShareArt({
  id,
  width,
  height,
  style,
  mini = false,
}: {
  id: ShareTemplateId;
  width: number;
  height: number;
  style: MushafStyle;
  mini?: boolean;
}) {
  if (width <= 0 || height <= 0) return null;
  const w = width;
  const h = height;
  const gid = `shareTpl-${id}-${mini ? 'm' : 'f'}`;
  const inset = mini ? 3.5 : 7.5;
  const radius = mini ? 8 : 12;
  let art: ReactNode = null;

  if (id === 'classic') {
    const gold = style.bannerGold ?? style.bannerAccent;
    art = (
      <>
        <Rect width={w} height={h} fill={style.page} />
        <Rect x={2} y={2} width={w - 4} height={h - 4} rx={radius} fill="none" stroke={style.bannerFrame} strokeWidth={1.8} />
        <Rect x={6} y={6} width={w - 12} height={h - 12} rx={radius - 3} fill="none" stroke={gold} strokeOpacity={0.6} strokeWidth={1} />
        <Rect x={w * 0.22} y={10} width={w * 0.56} height={7} rx={3.5} fill={style.bannerBand} stroke={style.bannerFrame} strokeWidth={0.8} />
      </>
    );
  } else if (id === 'mihrab') {
    art = (
      <>
        <Rect width={w} height={h} fill="#F3EAD3" />
        <Path d={archPath(w, h, 7, 30, 3, 4)} fill="#0F4A3C" stroke={GOLD} strokeWidth={mini ? 1 : 2} strokeLinejoin="round" />
        <Path d={archPath(w, h, 11, 31, 8, 7)} fill="none" stroke={GOLD} strokeOpacity={0.45} strokeWidth={1} strokeLinejoin="round" />
      </>
    );
  } else if (id === 'girih') {
    art = (
      <>
        <Defs>
          <RadialGradient id={gid} cx="50%" cy="50%" rx="74%" ry="74%" fx="50%" fy="50%">
            <Stop offset="0.45" stopColor="#142257" stopOpacity={1} />
            <Stop offset="0.68" stopColor="#142257" stopOpacity={0.72} />
            <Stop offset="1" stopColor="#142257" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={w} height={h} fill="#142257" />
        <Path d={starLattice(w, h, mini ? 20 : 40)} fill="none" stroke="#E2C272" strokeOpacity={0.5} strokeWidth={1} />
        <Rect width={w} height={h} fill={`url(#${gid})`} />
        <Rect x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} rx={radius - 3} fill="none" stroke="#E2C272" strokeOpacity={0.7} strokeWidth={1} />
      </>
    );
  } else if (id === 'manu') {
    const a = mini ? 4.75 : 9.75;
    const b = mini ? 7.5 : 13.5;
    const corner = mini ? 5 : 9.5;
    const size = mini ? 3 : 4.5;
    art = (
      <>
        <Defs>
          <RadialGradient id={gid} cx="50%" cy="50%" rx="71%" ry="71%" fx="50%" fy="50%">
            <Stop offset="0.3" stopColor="#F6ECD2" />
            <Stop offset="1" stopColor="#E6D5AC" />
          </RadialGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${gid})`} />
        <Rect x={a} y={a} width={w - 2 * a} height={h - 2 * a} rx={3} fill="none" stroke={MANU_GOLD} strokeWidth={mini ? 1 : 1.5} />
        <Rect x={b} y={b} width={w - 2 * b} height={h - 2 * b} rx={2} fill="none" stroke={MANU_GOLD} strokeOpacity={0.6} strokeWidth={1} />
        <Path
          d={diamond(corner, corner, size) + diamond(w - corner, corner, size) + diamond(corner, h - corner, size) + diamond(w - corner, h - corner, size)}
          fill={MANU_GOLD}
        />
      </>
    );
  } else if (id === 'sky') {
    const moon = mini ? 14 / 32 : 24 / 32;
    art = (
      <>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#070B26" />
            <Stop offset="0.7" stopColor="#1B2466" />
            <Stop offset="1" stopColor="#3A3379" />
          </LinearGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${gid})`} />
        {STARS.map(([x, y, r]) => (
          <Circle key={`${x}-${y}`} cx={(x / 100) * w} cy={(y / 100) * h} r={r} fill="#FFFFFF" />
        ))}
        <G transform={`translate(${n(w - (mini ? 18 : 40))} ${mini ? 4 : 14}) scale(${n(moon)})`}>
          <Path d="M21 4a13 13 0 1 0 8 19A11 11 0 0 1 21 4z" fill="#F4E3A6" />
        </G>
      </>
    );
  } else if (id === 'sun') {
    const cx = w / 2;
    const cy = h * 1.18;
    const reach = Math.hypot(cx, cy);
    const step = mini ? 9 : 23;
    const rings: number[] = [];
    for (let r = step - 0.5; r < reach && rings.length < 90; r += step) {
      if (r > cy - h) rings.push(r);
    }
    art = (
      <>
        <Defs>
          <RadialGradient id={gid} gradientUnits="userSpaceOnUse" cx={cx} cy={cy} rx={reach} ry={reach} fx={cx} fy={cy}>
            <Stop offset="0" stopColor="#FFE9B8" />
            <Stop offset="0.34" stopColor="#F8C9A6" />
            <Stop offset="0.62" stopColor="#E5C4D6" />
            <Stop offset="1" stopColor="#C9D3F2" />
          </RadialGradient>
        </Defs>
        <Rect width={w} height={h} fill={`url(#${gid})`} />
        {rings.map((r) => (
          <Circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke="#FFFFFF" strokeOpacity={0.34} strokeWidth={1} />
        ))}
      </>
    );
  } else if (id === 'zel') {
    const tile = mini ? 10 : 24;
    const bands = [0, h - tile];
    art = (
      <>
        <Rect width={w} height={h} fill="#FBF7EC" />
        {bands.map((y) => (
          <G key={y}>
            <Rect x={0} y={y} width={w} height={tile} fill="#12366B" />
            <Path d={diamondRow(w, y, tile, 11)} fill="#1E8F86" />
            <Path d={diamondRow(w, y, tile, 6)} fill="#F2E9D0" />
            <Path d={diamondRow(w, y, tile, 2.5) + studRow(w, y, tile)} fill="#C9962F" />
          </G>
        ))}
      </>
    );
  } else if (id === 'edit') {
    art = (
      <>
        <Rect width={w} height={h} fill="#F4F1EA" />
        {mini ? (
          <Rect x={7} y={h * 0.2} width={2} height={h * 0.6} fill="#A2371F" />
        ) : (
          <Rect x={16} y={18} width={3} height={Math.max(0, h - 36)} fill="#A2371F" />
        )}
      </>
    );
  } else {
    const p = sharePalette(id, style);
    const dark = id === 'ink';
    art = (
      <>
        <Rect width={w} height={h} fill={p.bg} />
        <Rect
          x={inset}
          y={inset}
          width={w - 2 * inset}
          height={h - 2 * inset}
          rx={radius - 3}
          fill="none"
          stroke={dark ? '#FFFFFF' : p.ink}
          strokeOpacity={dark ? 0.14 : 0.1}
          strokeWidth={1}
        />
      </>
    );
  }

  return (
    <Svg testID={mini ? undefined : `share-art-${id}`} width={w} height={h} viewBox={`0 0 ${n(w)} ${n(h)}`}>
      {art}
    </Svg>
  );
}

/** Fills the card behind the text and redraws the art whenever the card changes size. */
export function ShareArtLayer({ id, style }: { id: ShareTemplateId; style: MushafStyle }) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  return (
    <View
      testID="share-art-layer"
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setSize((previous) => (previous.width === width && previous.height === height ? previous : { width, height }));
      }}
    >
      <ShareArt id={id} width={size.width} height={size.height} style={style} />
    </View>
  );
}

/** Room each template leaves around the text so it never runs over the art. Percentages are of the card's width. */
const PADDING: Record<Exclude<ShareTemplateId, 'classic'>, { top: DimensionValue; bottom: DimensionValue; side: DimensionValue }> = {
  mihrab: { top: '21%', bottom: '9%', side: '13%' },
  girih: { top: 26, bottom: 22, side: 24 },
  manu: { top: 28, bottom: 24, side: 26 },
  sky: { top: 44, bottom: 22, side: 22 },
  sun: { top: 26, bottom: 22, side: 22 },
  zel: { top: 40, bottom: 40, side: 22 },
  edit: { top: 24, bottom: 22, side: 22 },
  plain: { top: 26, bottom: 22, side: 22 },
  ink: { top: 26, bottom: 22, side: 22 },
};

/**
 * The text of an art template: surah label, the ayah, its meaning, and the reference. It sits in
 * normal layout above the art, so a long ayah makes the card taller instead of being cut off.
 * `arabic` and `marker` are drawn exactly as they are given.
 */
export function ShareTemplateBody({
  id,
  palette,
  label,
  arabic,
  marker,
  arabicFontSize,
  arabicLineHeight,
  meaning,
  reference,
  verseNumber,
}: {
  id: Exclude<ShareTemplateId, 'classic'>;
  palette: SharePalette;
  label: string;
  arabic: string;
  marker: string;
  arabicFontSize: number;
  arabicLineHeight: number;
  meaning: string;
  reference: string;
  verseNumber: number;
}) {
  const pad = PADDING[id];
  const editorial = id === 'edit';
  return (
    <View
      testID={`share-template-body-${id}`}
      style={[
        styles.body,
        { paddingTop: pad.top, paddingBottom: pad.bottom, paddingHorizontal: pad.side },
        editorial && styles.bodyEditorial,
      ]}
    >
      {editorial && (
        <Text allowFontScaling={false} accessible={false} importantForAccessibility="no" style={[styles.bigNumber, { color: palette.ink }]}>
          {String(verseNumber)}
        </Text>
      )}
      <View
        style={[
          styles.labelWrap,
          editorial && styles.startSelf,
          id === 'manu' && [styles.labelPill, { borderColor: MANU_GOLD, backgroundColor: withAlpha(MANU_GOLD, 0.12) }],
        ]}
      >
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.label, { color: palette.accent }]}>
          {label.toUpperCase()}
        </Text>
      </View>
      <Text
        testID="ayah-share-arabic"
        accessibilityLanguage="ar"
        allowFontScaling={false}
        style={[
          styles.arabic,
          editorial && styles.arabicEditorial,
          { color: palette.ink, fontSize: arabicFontSize, lineHeight: arabicLineHeight },
        ]}
      >
        {arabic}
        {' '}
        <Text accessibilityLanguage="ar" allowFontScaling={false} style={{ fontFamily: 'UthmanicHafs', fontSize: arabicFontSize, color: palette.accent }}>
          {marker}
        </Text>
      </Text>
      {meaning !== '' && (
        <Text
          testID="ayah-share-translation"
          style={[styles.meaning, editorial && styles.meaningEditorial, { color: palette.ink }]}
        >
          {meaning}
        </Text>
      )}
      <Text allowFontScaling={false} style={[styles.reference, editorial && styles.textStart, { color: palette.accent }]}>
        {reference}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  bodyEditorial: {
    alignItems: 'stretch',
    paddingLeft: 34,
  },
  startSelf: {
    alignSelf: 'flex-start',
  },
  textStart: {
    textAlign: 'left',
  },
  labelWrap: {
    maxWidth: '64%',
  },
  labelPill: {
    maxWidth: '80%',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontFamily: font.uiSemiBold,
    fontSize: 10.5,
    letterSpacing: 1.5,
    textAlign: 'center',
  },
  arabic: {
    fontFamily: 'UthmanicHafs',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  arabicEditorial: {
    textAlign: 'right',
  },
  meaning: {
    fontFamily: font.ui,
    fontSize: 13.5,
    lineHeight: 19.5,
    textAlign: 'center',
    opacity: 0.92,
  },
  meaningEditorial: {
    fontFamily: font.reading,
    fontSize: 15.5,
    lineHeight: 22,
    textAlign: 'left',
    opacity: 1,
  },
  reference: {
    fontFamily: font.uiSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.2,
    textAlign: 'center',
    marginTop: 2,
  },
  bigNumber: {
    position: 'absolute',
    right: 8,
    bottom: -22,
    fontFamily: font.uiSemiBold,
    fontSize: 120,
    lineHeight: 124,
    letterSpacing: -5,
    opacity: 0.06,
  },
});
