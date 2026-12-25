import { memo, type ComponentRef, type RefObject, useState } from 'react';
import { copy } from '../../copy';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polygon, Rect } from 'react-native-svg';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { uthmanicHafsText } from './MushafLines';
import { getMushafStyle, MUSHAF_STYLE_IDS, type MushafStyle, type MushafStyleId } from './mushafStyles';
import {
  SHARE_TEMPLATE_IDS,
  SHARE_TEMPLATE_LABEL,
  ShareArt,
  ShareArtLayer,
  sharePalette,
  ShareTemplateBody,
  shareTemplateUsesTheme,
  type ShareTemplateId,
} from './AyahShareTemplates';
import { SurahBanner } from './SurahBanner';
import { onlyOne } from '../../ui/tapGuard';
import { currentLanguage, t } from '../../i18n/store';
import { pageText } from './text/page';
import { shareCardText, surahFacts } from './text/readerWords';

/** The paper's name for a small chip: "Green", not "Madinah Green". */
const shortPaperName = (paper: MushafStyle) =>
  paper.id === 'green' ? t('markerNames.emerald') : paper.id === 'night' ? copy.tafsirNightStyle : paper.name;

export interface AyahShareCardProps {
  verseKey: string;
  verseNumber: number;
  arabicText: string;
  englishText: string;
  surahNameSimple: string;
  surahNameArabic?: string;
  revelationPlace?: string;
  juzNumber?: number;
  pageNumber?: number;
  styleId: MushafStyleId;
  onChangeStyleId?: (id: MushafStyleId) => void;
  /** Set on the card itself (not the style chips) so it can be captured as a picture. */
  cardRef?: RefObject<ComponentRef<typeof View> | null>;
}

function arabicIndic(n: number): string {
  return String(n).replace(/\d/g, (d) => String.fromCharCode(0x0660 + Number(d)));
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapLines(text: string, maxChars: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0]!;
  for (let i = 1; i < words.length; i++) {
    const word = words[i]!;
    if ((current + ' ' + word).length <= maxChars) {
      current += ' ' + word;
    } else {
      lines.push(current);
      current = word;
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Generates a standalone high-resolution (1080 wide, at least 1350 tall) illuminated SVG poster matching the active
 * Mushaf style so the card can also be exported as a vector file via `expo-sharing`.
 */
export function buildAyahShareSvg({
  verseKey,
  verseNumber,
  arabicText,
  englishText,
  surahNameSimple,
  surahNameArabic,
  juzNumber,
  pageNumber,
  style,
}: {
  verseKey: string;
  verseNumber: number;
  arabicText: string;
  englishText: string;
  surahNameSimple: string;
  surahNameArabic?: string;
  juzNumber?: number;
  pageNumber?: number;
  style: MushafStyle;
}): string {
  const gold = style.bannerGold ?? style.bannerAccent;
  const arLines = wrapLines(`${arabicText} ﴿${arabicIndic(verseNumber)}﴾`, 38);
  const enLines = wrapLines(englishText ? `“${englishText}”` : '', 52);
  // A longer ayah starts higher, but never under the surah's name; past that the poster grows, so
  // the whole ayah and its whole meaning are always on it.
  const arStartY = Math.max(334, 470 - Math.max(0, (arLines.length - 2) * 34));
  const enStartY = arStartY + arLines.length * 86 + 110;
  const lastLineY = enStartY + Math.max(0, enLines.length - 1) * 54;
  const totalHeight = Math.max(1350, lastLineY + 230);
  const metaBadge = [
    shareCardText('surahRef', { name: surahNameSimple, key: verseKey }),
    juzNumber ? copy.readJuzN(juzNumber) : '',
    pageNumber ? pageText.pageLabel(pageNumber) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 ${totalHeight}" width="1080" height="${totalHeight}">`,
    `<rect width="1080" height="${totalHeight}" rx="48" fill="${style.page}"/>`,
    `<rect x="44" y="44" width="992" height="${totalHeight - 88}" rx="34" fill="none" stroke="${style.bannerFrame}" stroke-width="4"/>`,
    `<rect x="60" y="60" width="960" height="${totalHeight - 120}" rx="26" fill="none" stroke="${gold}" stroke-width="1.8" stroke-opacity="0.65"/>`,
    `<rect x="180" y="130" width="720" height="92" rx="46" fill="${style.bannerBand}" stroke="${style.bannerFrame}" stroke-width="3"/>`,
    `<text x="540" y="190" text-anchor="middle" fill="${style.bannerNameInk}" font-size="42" font-weight="bold" direction="rtl">${escapeXml(
      surahNameArabic ? `سُورَةُ ${surahNameArabic}` : surahNameSimple,
    )}</text>`,
    ...arLines.map(
      (line, idx) =>
        `<text x="540" y="${arStartY + idx * 86}" text-anchor="middle" fill="${style.ink}" font-size="52" direction="rtl">${escapeXml(line)}</text>`,
    ),
    `<line x1="360" y1="${enStartY - 64}" x2="720" y2="${enStartY - 64}" stroke="${gold}" stroke-width="2" stroke-opacity="0.5"/>`,
    `<circle cx="540" cy="${enStartY - 64}" r="7" fill="${gold}"/>`,
    ...enLines.map(
      (line, idx) =>
        `<text x="540" y="${enStartY + idx * 54}" text-anchor="middle" fill="${style.ink}" fill-opacity="0.88" font-size="34">${escapeXml(line)}</text>`,
    ),
    `<text x="540" y="${totalHeight - 150}" text-anchor="middle" fill="${style.bannerFrame}" font-size="28" font-weight="600">${escapeXml(metaBadge)}</text>`,
    `<text x="540" y="${totalHeight - 104}" text-anchor="middle" fill="${style.muted}" font-size="22" letter-spacing="4">JARIYA · ${escapeXml(shareCardText('tagline'))}</text>`,
    `</svg>`,
  ].join('\n');
}

/**
 * Shares the formatted ayah card payload via the native OS share sheet, and writes the
 * illuminated SVG card into the cache directory when available.
 */
export async function shareAyahCard(props: {
  verseKey: string;
  verseNumber: number;
  arabicText: string;
  englishText: string;
  surahNameSimple: string;
  surahNameArabic?: string;
  juzNumber?: number;
  pageNumber?: number;
  styleId: MushafStyleId;
}): Promise<void> {
  void haptics.tick();
  const style = getMushafStyle(props.styleId);
  // An Arabic reader has just read the surah's name in Arabic: do not say it again in Latin letters.
  const arabicReader = currentLanguage() === 'ar';
  const titleHeader = props.surahNameArabic
    ? `سُورَةُ ${props.surahNameArabic} ${arabicReader ? '' : `· ${copy.targetSurah(props.surahNameSimple)} `}(${props.verseKey})`
    : `${props.surahNameSimple} (${props.verseKey})`;
  const footerMeta = [
    props.juzNumber ? copy.readJuzN(props.juzNumber) : '',
    props.pageNumber ? pageText.pageLabel(props.pageNumber) : '',
    shareCardText('brand'),
  ]
    .filter(Boolean)
    .join(' · ');

  const formattedArabic = props.arabicText
    ? `${props.arabicText} ﴿${arabicIndic(props.verseNumber)}﴾`
    : '';
  const formattedEnglish = props.englishText ? `“${props.englishText}”` : '';

  const message = [
    formattedArabic,
    formattedEnglish,
    `— ${titleHeader}`,
    footerMeta,
  ]
    .filter(Boolean)
    .join('\n\n');

  let fileUri: string | undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('expo-file-system') as {
      Directory?: new (...u: unknown[]) => { exists: boolean; create: (o?: object) => void };
      File?: new (...u: unknown[]) => { uri: string; write?: (s: string) => void };
      Paths?: { cache?: unknown };
    };
    if (fs?.Directory && fs?.File && fs?.Paths?.cache) {
      const dir = new fs.Directory(fs.Paths.cache, 'share-cards');
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const safeKey = props.verseKey.replace(/[^0-9A-Za-z_-]/g, '_');
      const file = new fs.File(dir, `jariya-ayah-${safeKey}-${props.styleId}.svg`);
      if (typeof file.write === 'function') {
        file.write(
          buildAyahShareSvg({
            ...props,
            style,
          }),
        );
        fileUri = file.uri;
      }
    }
  } catch {
    // Non-fatal in unit test or web environments without native cache directory.
  }

  try {
    await onlyOne('share-sheet', () =>
      Share.share(
        fileUri
          ? { title: titleHeader, message, url: fileUri }
          : { title: titleHeader, message },
      ),
    );
  } catch {
    // User dismissed share sheet.
  }
}

export type ShareShape = 'fit' | 'square' | 'story';
const SHAPES: ShareShape[] = ['fit', 'square', 'story'];
/** Height over width. A long ayah still grows the card past this; nothing is ever cut off. */
const SHAPE_RATIO: Record<Exclude<ShareShape, 'fit'>, number> = { square: 1, story: 16 / 9 };
const SHAPE_LABEL: Record<ShareShape, () => string> = {
  fit: () => copy.shareShapeFit,
  square: () => copy.shareShapeSquare,
  story: () => copy.shareShapeStory,
};

/**
 * Illuminated Madinah Mushaf Share Card Template:
 * Renders a manuscript-framed card preview right inside `AyahActions`, with 4 live selectable
 * Mushaf palettes (Madinah Green, Cyan & Rose, Warm Parchment, Madinah Night), authentic
 * `SurahBanner`, `UthmanicHafs` calligraphy + ornate ayah medallion, Rub el Hizb divider,
 * English translation, and Jariya Waqf seal.
 */
export const AyahShareCard = memo(function AyahShareCard({
  verseKey,
  verseNumber,
  arabicText,
  englishText,
  surahNameSimple,
  surahNameArabic,
  revelationPlace,
  juzNumber,
  pageNumber,
  styleId,
  onChangeStyleId,
  cardRef,
}: AyahShareCardProps) {
  const s = getMushafStyle(styleId);
  const j = useJariya();
  // The art around the ayah. `classic` is the illuminated Mushaf frame; the others are in AyahShareTemplates.
  const [template, setTemplate] = useState<ShareTemplateId>('classic');
  const palette = sharePalette(template, s);
  // The picture's shape: as tall as the ayah needs, or at least a square, or at least a 9:16 story.
  const [shape, setShape] = useState<ShareShape>('fit');
  const [cardWidth, setCardWidth] = useState(0);
  const minHeight = shape === 'fit' || cardWidth === 0 ? undefined : Math.round(cardWidth * SHAPE_RATIO[shape]);
  const gold = s.bannerGold ?? (s.id === 'green' ? '#C59B27' : s.id === 'warm' ? '#B58932' : s.bannerAccent);
  const hafsArabic = uthmanicHafsText(arabicText, false);
  const hafsMarker = uthmanicHafsText(`۝${arabicIndic(verseNumber)}`, true);
  const bannerTitle = surahNameArabic ? `سُورَةُ ${surahNameArabic}` : copy.targetSurah(surahNameSimple);

  const arabicFontSize = arabicText.length > 220
    ? 20
    : arabicText.length > 120
      ? 23
      : 26;
  const arabicLineHeight = Math.round(arabicFontSize * 1.85);

  const metaPills = [
    `${surahNameSimple} ${verseKey}`,
    juzNumber && juzNumber > 0 ? copy.readJuzN(juzNumber) : null,
    pageNumber && pageNumber > 0 ? pageText.pageLabel(pageNumber) : null,
    revelationPlace ? surahFacts(revelationPlace === 'madinah' ? 'madani' : 'makki') : null,
  ].filter(Boolean) as string[];

  return (
    <View testID="ayah-share-template" style={styles.wrapper}>
      {/* Illuminated Manuscript Frame */}
      <View
        ref={cardRef}
        collapsable={false}
        testID={`ayah-share-card-${styleId}`}
        onLayout={(e) => {
          const next = Math.round(e.nativeEvent.layout.width);
          setCardWidth((previous) => (previous === next ? previous : next));
        }}
        style={[
          styles.outerCard,
          template === 'classic'
            ? { backgroundColor: s.page, borderColor: s.bannerFrame, minHeight }
            : [styles.artCard, { backgroundColor: palette.bg, minHeight }],
          s.isDark ? styles.shadowDark : styles.shadowLight,
        ]}
      >
        {template !== 'classic' && (
          <>
            <ShareArtLayer id={template} style={s} />
            <ShareTemplateBody
              id={template}
              palette={palette}
              label={surahNameSimple}
              arabic={hafsArabic}
              marker={hafsMarker}
              arabicFontSize={arabicFontSize}
              arabicLineHeight={arabicLineHeight}
              meaning={englishText}
              reference={`${surahNameSimple} ${verseKey} · Jariya`}
              verseNumber={verseNumber}
            />
          </>
        )}
        {/* Classic: inner double-ruled filigree frame */}
        {template === 'classic' && (
        <View
          style={[
            styles.innerFrame,
            {
              borderColor: `${gold}88`,
            },
          ]}
        >
          {/* 4 Illuminated Corner Khatam Rosettes */}
          <CornerOrnament position="tl" primary={s.bannerFrame} gold={gold} />
          <CornerOrnament position="tr" primary={s.bannerFrame} gold={gold} />
          <CornerOrnament position="bl" primary={s.bannerFrame} gold={gold} />
          <CornerOrnament position="br" primary={s.bannerFrame} gold={gold} />

          {/* Top Illuminated Surah Banner */}
          <View style={styles.bannerWrap}>
            <SurahBanner name={bannerTitle} chapterId={Number(verseKey.split(':')[0])} height={38} style={s} revelationPlace={revelationPlace} />
          </View>

          {/* Arabic Ayah Calligraphy + Ornate Medallion */}
          <View style={styles.arabicSection}>
            <Text
              testID="ayah-share-arabic"
              accessibilityLanguage="ar"
              allowFontScaling={false}
              style={[
                styles.arabicText,
                {
                  color: s.ink,
                  fontSize: arabicFontSize,
                  lineHeight: arabicLineHeight,
                },
              ]}
            >
              {hafsArabic}
              {' '}
              <Text
                accessibilityLanguage="ar"
                allowFontScaling={false}
                style={{
                  fontFamily: 'UthmanicHafs',
                  fontSize: arabicFontSize,
                  color: s.medallion,
                }}
              >
                {hafsMarker}
              </Text>
            </Text>
          </View>

          {/* Rub el Hizb 8-Pointed Star Divider */}
          {englishText !== '' && (
            <View style={styles.dividerRow}>
              <View style={[styles.dividerLine, { backgroundColor: `${gold}55` }]} />
              <Svg width={18} height={18} viewBox="0 0 24 24">
                <Rect x={5.5} y={5.5} width={13} height={13} stroke={s.bannerFrame} strokeWidth={1.3} fill={s.bannerCartouche} />
                <Polygon points="12,3 21,12 12,21 3,12" stroke={gold} strokeWidth={1.3} fill="none" />
                <Circle cx={12} cy={12} r={2.4} fill={s.medallion} />
              </Svg>
              <View style={[styles.dividerLine, { backgroundColor: `${gold}55` }]} />
            </View>
          )}

          {/* Editorial English Translation */}
          {englishText !== '' && (
            <Text
              testID="ayah-share-translation"
              style={[
                styles.translationText,
                {
                  color: s.ink,
                },
              ]}
            >
              {`“${englishText}”`}
            </Text>
          )}

          {/* Metadata Citation & Jariya Seal Footer */}
          <View style={[styles.footer, { borderTopColor: `${s.rule}30` }]}>
            <View style={styles.metaRow}>
              {metaPills.map((pillText, idx) => (
                <View
                  key={pillText}
                  style={[
                    styles.metaBadge,
                    {
                      backgroundColor: idx === 0 ? s.bannerBand : 'transparent',
                      borderColor: idx === 0 ? `${s.bannerFrame}66` : `${s.rule}44`,
                    },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.metaBadgeText,
                      { color: idx === 0 ? s.bannerNameInk : s.muted },
                    ]}
                  >
                    {pillText}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.brandSeal}>
              <View style={[styles.brandDot, { backgroundColor: gold }]} />
              <Text allowFontScaling={false} style={[styles.brandText, { color: s.muted }]}>
                JARIYA
              </Text>
            </View>
          </View>
        </View>
        )}
      </View>

      {/* Art template: a strip of small previews */}
      {onChangeStyleId && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityRole="radiogroup"
          accessibilityLabel={copy.shareTpl}
          contentContainerStyle={styles.templateStrip}
        >
          {SHARE_TEMPLATE_IDS.map((id) => {
            const active = id === template;
            const name = SHARE_TEMPLATE_LABEL[id]();
            const preview = sharePalette(id, s);
            return (
              <Pressable
                key={id}
                testID={`share-card-template-${id}`}
                accessibilityRole="radio"
                accessibilityLabel={name}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  void haptics.select();
                  setTemplate(id);
                }}
                style={styles.templateItem}
              >
                <View style={[styles.templateRing, { borderColor: active ? j.accent : 'transparent' }]}>
                  <View style={[styles.templateSwatch, { backgroundColor: preview.bg }]}>
                    <ShareArt id={id} width={TEMPLATE_SWATCH} height={TEMPLATE_SWATCH} style={s} mini />
                    <View pointerEvents="none" style={styles.templateLines}>
                      <View style={[styles.templateLine, { backgroundColor: preview.ink }]} />
                      <View style={[styles.templateLine, styles.templateLineShort, { backgroundColor: preview.ink }]} />
                    </View>
                  </View>
                </View>
                <View style={[styles.templateName, active && { backgroundColor: withAlpha(j.accent, 0.14) }]}>
                  <Text
                    numberOfLines={1}
                    allowFontScaling={false}
                    style={[
                      styles.templateNameText,
                      { color: active ? j.accent : j.muted, fontFamily: active ? font.uiSemiBold : font.uiMedium },
                    ]}
                  >
                    {name}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {/* Shape of the shared picture */}
      {onChangeStyleId && (
        <View accessibilityRole="radiogroup" accessibilityLabel={copy.shareShape} style={styles.themeBar}>
          {SHAPES.map((id) => {
            const active = id === shape;
            return (
              <Pressable
                key={id}
                testID={`share-card-shape-${id}`}
                accessibilityRole="radio"
                accessibilityLabel={SHAPE_LABEL[id]()}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  void haptics.select();
                  setShape(id);
                }}
                style={[
                  styles.themeChip,
                  { borderColor: active ? s.bannerFrame : 'rgba(127,127,127,0.35)', backgroundColor: active ? s.bannerBand : 'transparent' },
                ]}
              >
                <Text style={[styles.themeChipLabel, { color: active ? s.ink : '#8A8A8A' }]}>{SHAPE_LABEL[id]()}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Theme Swatch Selector Bar: only for templates that take their colours from the theme */}
      {onChangeStyleId && shareTemplateUsesTheme(template) && (
        <View
          accessibilityRole="radiogroup"
          accessibilityLabel={shareCardText('theme')}
          style={styles.themeBar}
        >
          {MUSHAF_STYLE_IDS.map((id) => {
            const theme = getMushafStyle(id);
            const active = id === styleId;
            return (
              <Pressable
                key={id}
                testID={`share-card-theme-${id}`}
                accessibilityRole="radio"
                accessibilityLabel={shareCardText('themeNamed', { name: theme.name })}
                accessibilityState={{ selected: active }}
                onPress={() => {
                  void haptics.select();
                  onChangeStyleId(id);
                }}
                style={[
                  styles.themeChip,
                  {
                    backgroundColor: theme.page,
                    borderColor: active ? theme.bannerFrame : `${theme.rule}55`,
                    borderWidth: active ? 1.8 : 1,
                  },
                ]}
              >
                <View style={[styles.themeSwatchDot, { backgroundColor: theme.bannerFrame }]} />
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  style={[
                    styles.themeChipLabel,
                    {
                      color: theme.ink,
                      fontFamily: active ? font.uiSemiBold : font.uiMedium,
                    },
                  ]}
                >
                  {shortPaperName(theme)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
});

function CornerOrnament({
  position,
  primary,
  gold,
}: {
  position: 'tl' | 'tr' | 'bl' | 'br';
  primary: string;
  gold: string;
}) {
  const posStyle =
    position === 'tl'
      ? styles.cornerTL
      : position === 'tr'
        ? styles.cornerTR
        : position === 'bl'
          ? styles.cornerBL
          : styles.cornerBR;
  const rotation =
    position === 'tl'
      ? '0deg'
      : position === 'tr'
        ? '90deg'
        : position === 'br'
          ? '180deg'
          : '270deg';

  return (
    <View pointerEvents="none" style={[styles.cornerOrnament, posStyle, { transform: [{ rotate: rotation }] }]}>
      <Svg width={20} height={20} viewBox="0 0 20 20">
        <Path d="M1 19 L1 4 Q1 1 4 1 L19 1" stroke={primary} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <Path d="M4.5 15 L4.5 6 Q4.5 4.5 6 4.5 L15 4.5" stroke={gold} strokeWidth={1} fill="none" strokeLinecap="round" />
        <Circle cx={4.5} cy={4.5} r={1.8} fill={gold} />
      </Svg>
    </View>
  );
}

export function ShareCardButton({
  label,
  styleId,
  onPress,
}: {
  label: string;
  styleId: MushafStyleId;
  onPress: () => void;
}) {
  const s = getMushafStyle(styleId);
  return (
    <Pressable
      testID="share-ayah-card-cta"
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.shareCta,
        {
          backgroundColor: s.play,
        },
      ]}
    >
      <Icon name="share" color={s.playInk} size={17} />
      <Text style={[styles.shareCtaText, { color: s.playInk }]}>{label}</Text>
    </Pressable>
  );
}

const TEMPLATE_SWATCH = 52;

const styles = StyleSheet.create({
  wrapper: {
    gap: 10,
  },
  artCard: {
    borderWidth: 0,
    padding: 0,
  },
  templateStrip: {
    gap: 6,
    paddingVertical: 2,
  },
  templateItem: {
    width: 66,
    alignItems: 'center',
    gap: 4,
  },
  templateRing: {
    padding: 2,
    borderRadius: 16,
    borderWidth: 2,
  },
  templateSwatch: {
    width: TEMPLATE_SWATCH,
    height: TEMPLATE_SWATCH,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(127,127,127,0.35)',
  },
  templateLines: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingTop: 6,
  },
  templateLine: {
    width: 22,
    height: 2.5,
    borderRadius: 1.25,
    opacity: 0.85,
  },
  templateLineShort: {
    width: 14,
    opacity: 0.55,
  },
  templateName: {
    maxWidth: 66,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
  },
  templateNameText: {
    fontSize: 10.5,
  },
  outerCard: {
    borderRadius: 22,
    borderWidth: 1.8,
    padding: 5,
    overflow: 'hidden',
  },
  shadowLight: {
    shadowColor: '#000',
    shadowOpacity: 0.09,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  shadowDark: {
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 7 },
    elevation: 6,
  },
  innerFrame: {
    borderRadius: 17,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    gap: 12,
    position: 'relative',
    // In a square or story shape the frame fills the card and the ayah sits in the middle.
    flexGrow: 1,
    justifyContent: 'center',
  },
  cornerOrnament: {
    position: 'absolute',
    width: 20,
    height: 20,
    zIndex: 2,
  },
  cornerTL: { top: 4, left: 4 },
  cornerTR: { top: 4, right: 4 },
  cornerBL: { bottom: 4, left: 4 },
  cornerBR: { bottom: 4, right: 4 },
  bannerWrap: {
    marginHorizontal: 4,
  },
  arabicSection: {
    paddingHorizontal: 6,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arabicText: {
    fontFamily: 'UthmanicHafs',
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 24,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  translationText: {
    fontFamily: font.reading,
    fontSize: 15,
    lineHeight: 22.5,
    textAlign: 'center',
    paddingHorizontal: 8,
    opacity: 0.92,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 10,
    marginTop: 2,
    gap: 8,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    flex: 1,
  },
  metaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  metaBadgeText: {
    fontFamily: font.uiSemiBold,
    fontSize: 10.5,
    letterSpacing: 0.2,
  },
  brandSeal: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  brandDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  brandText: {
    fontFamily: font.uiSemiBold,
    fontSize: 10,
    letterSpacing: 1.4,
  },
  themeBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  themeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 8,
  },
  themeSwatchDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  themeChipLabel: {
    fontSize: 11,
  },
  shareCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 46,
    borderRadius: 15,
    paddingHorizontal: 16,
  },
  shareCtaText: {
    fontFamily: font.uiSemiBold,
    fontSize: 14.5,
  },
});

/**
 * Shares the card on screen as a PNG picture. Returns false when the picture could not be made
 * or shared (old build without the capture module, web, sharing unavailable), so the caller can
 * fall back to sharing text.
 */
export async function shareAyahPicture(card: RefObject<ComponentRef<typeof View> | null>, title: string): Promise<boolean> {
  if (!card.current) return false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Sharing = require('expo-sharing') as typeof import('expo-sharing');
    if (!(await Sharing.isAvailableAsync())) return false;
    const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
    await onlyOne('share-sheet', () => Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: title }));
    return true;
  } catch {
    return false;
  }
}

export type SavePictureResult = 'saved' | 'denied' | 'failed';

/**
 * Saves the card as a PNG straight to the photo library. The share sheet's own "Save Image" is
 * easy to miss (and is absent on some phones), so the card offers this as its own button. Asks only
 * for permission to add photos, never to read them.
 */
export async function saveAyahPicture(card: RefObject<ComponentRef<typeof View> | null>): Promise<SavePictureResult> {
  if (!card.current) return 'failed';
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const MediaLibrary = require('expo-media-library/legacy') as typeof import('expo-media-library/legacy');
    const permission = await MediaLibrary.requestPermissionsAsync(true, ['photo']);
    if (!permission.granted) return 'denied';
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
    const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
    await MediaLibrary.saveToLibraryAsync(uri);
    return 'saved';
  } catch {
    return 'failed';
  }
}
