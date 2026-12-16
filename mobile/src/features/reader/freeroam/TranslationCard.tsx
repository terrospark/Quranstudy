import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { router } from '../../../navigation/router';
import { BlurView } from 'expo-blur';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  FadeIn,
  FadeOut,
  ZoomIn,
  ZoomOut,
  runOnJS,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useVerses } from '../../../api/queries';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useA11y, useGlassOn } from '../../../ui/a11y';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { translationForDisplay } from '../VerseTile';
import { getMushafStyle } from '../mushafStyles';
import { useReaderSettings } from '../readerSettings';
import type { AyahBand } from './ayahBand';
import type { ChromePalette } from './chromePalette';
import { useShareAyah } from './useFreeroamBarActions';
import { useContentDimensions } from '../../../ui/primitives/contentWidth';

/** Where the card was opened: the screen y of the tap and the page's scroll then. */
export interface CardAnchor {
  /** Every line of the ayah, in the same screen terms as y; without it a band of SPOTLIGHT_BAND around y. */
  band?: AyahBand;
  y: number;
  scroll: number;
}

interface Props {
  verseKey: string;
  /** Null docks the card under the header, with no spotlight: the Ayah in view, or the Recited ayah. */
  anchor: CardAnchor | null;
  /** The page's live scroll offset, so the card and spotlight ride with the ayah. */
  scrollY: SharedValue<number>;
  headerBottom: number;
  barTop: number;
  palette: ChromePalette;
  style: ReturnType<typeof getMushafStyle>;
  /** True while the page is being pinched: the card steps aside until the reflow settles. */
  hidden: boolean;
  onClose: () => void;
}

/** The clear band left around the tapped ayah; the page is quiet above and below it. */
export const SPOTLIGHT_BAND = 132;
/** The card's tallest, as a share of the screen; a long Translation scrolls inside it. */
export const CARD_MAX_SHARE = 0.4;
const GAP = 10;
const SWIPE_CLOSE = 60;

const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/** The Translation of one ayah, in the reader's chosen Translation, footnote marks stripped. */
export function useCardTranslation(verseKey: string) {
  const [chapter, verse] = verseKey.split(':').map(Number);
  const translationId = useReaderSettings((s) => s.translationId);
  const query = useVerses(chapter, translationId);
  const ayah = query.data?.find((v) => v.verseNumber === verse);
  const found = ayah?.translations?.[0];
  return {
    /** The ayah itself, with its words: the Meaning ribbon draws its Arabic and word by word from it. */
    verse: ayah,
    loading: !!query.isLoading && !query.data,
    text: found ? translationForDisplay(found.text).trim() || null : null,
    source: found?.resourceName ?? '',
  };
}

/** The clear band of an anchor: its ayah's lines, else a fixed band around the tap. */
export function bandOf(anchor: CardAnchor): AyahBand {
  return anchor.band ?? { top: anchor.y - SPOTLIGHT_BAND / 2, bottom: anchor.y + SPOTLIGHT_BAND / 2 };
}

/** Spotlight: the page dimmed above and below the ayah's band, riding with the page. */
function Spotlight({ anchor, scrollY, isDark }: { anchor: CardAnchor; scrollY: SharedValue<number>; isDark: boolean }) {
  const { top: bandTop, bottom: bandBottom } = bandOf(anchor);
  const top = useAnimatedStyle(() => ({ height: Math.max(0, bandTop - (scrollY.value - anchor.scroll)) }));
  const bottom = useAnimatedStyle(() => ({ top: Math.max(0, bandBottom - (scrollY.value - anchor.scroll)) }));
  // Paper fades toward itself and night toward black, so the dimmed Arabic stays legible but quiet.
  const veil = isDark ? 'rgba(0,0,0,0.54)' : 'rgba(250,247,238,0.68)';
  return (
    <Animated.View testID="translation-spotlight" entering={FadeIn.duration(320)} exiting={FadeOut.duration(200)} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View testID="translation-veil-above" style={[styles.veilTop, { backgroundColor: veil }, top]} />
      <Animated.View testID="translation-veil-below" style={[styles.veilBottom, { backgroundColor: veil }, bottom]} />
    </Animated.View>
  );
}

export function TranslationCard({ verseKey, anchor, scrollY, headerBottom, barTop, palette, style, hidden, onClose }: Props) {
  const { height } = useContentDimensions();
  const { reduceMotion } = useA11y();
  const glass = useGlassOn();
  const t = useCardTranslation(verseKey);
  const share = useShareAyah(Number(verseKey.split(':')[0]));
  const [cardHeight, setCardHeight] = useState(0);
  const maxHeight = Math.round(height * CARD_MAX_SHARE);
  const verse = Number(verseKey.split(':')[1]);

  // Under the ayah when it fits above the bar, else over it; docked under the header with no anchor.
  // The card clears the ayah's whole band: under its last line when it fits above the bar, else over its first.
  const band = anchor ? bandOf(anchor) : { top: 0, bottom: 0 };
  // Which side is chosen where the ayah sits on screen when the card opens (or moves to a new ayah).
  const screenBottom = useMemo(() => (anchor ? bandOf(anchor).bottom - (scrollY.get() - anchor.scroll) : 0), [anchor, scrollY]);
  const below = !anchor || screenBottom + GAP + (cardHeight || maxHeight) < barTop;
  const shift = useDerivedValue(() => (anchor ? scrollY.value - anchor.scroll : 0));
  const ride = useAnimatedStyle(() => {
    if (!anchor) return { transform: [{ translateY: headerBottom + 12 }] };
    return { transform: [{ translateY: below ? band.bottom - shift.value + GAP : band.top - shift.value - GAP - cardHeight }] };
  });
  const fade = useAnimatedStyle(() => ({ opacity: withTiming(hidden ? 0 : 1, { duration: reduceMotion ? 0 : 160 }) }), [hidden]);

  const swipe = Gesture.Pan()
    .activeOffsetY(12)
    .onEnd((e) => {
      if (e.translationY > SWIPE_CLOSE) runOnJS(onClose)();
    });

  const onLayout = (e: LayoutChangeEvent) => setCardHeight(Math.round(e.nativeEvent.layout.height));
  const openTafsir = () => {
    void haptics.select();
    router.push(`/reader/tafsir?key=${verseKey}` as never);
  };

  return (
    <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} style={[StyleSheet.absoluteFill, fade]}>
      {anchor && <Spotlight anchor={anchor} scrollY={scrollY} isDark={style.isDark} />}
      <Animated.View pointerEvents="box-none" style={[styles.rider, ride]}>
        <GestureDetector gesture={swipe}>
          <Animated.View
            testID="translation-card"
            accessibilityLabel={copy.translationCardLabel(verseKey)}
            onLayout={onLayout}
            entering={reduceMotion ? FadeIn.duration(120) : ZoomIn.springify().damping(17).stiffness(190)}
            exiting={reduceMotion ? FadeOut.duration(100) : ZoomOut.duration(150)}
            style={[styles.card, { maxHeight }]}
          >
            {glass ? (
              <>
                <BlurView intensity={42} tint={palette.scheme} style={[StyleSheet.absoluteFill, styles.round]} />
                <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: palette.strip, opacity: 0.9 }]} />
              </>
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: palette.strip }]} />
            )}
            {anchor && (
              <View
                style={[
                  styles.tail,
                  below ? { top: -9, borderBottomWidth: 9, borderBottomColor: palette.strip } : { bottom: -9, borderTopWidth: 9, borderTopColor: palette.strip },
                ]}
              />
            )}
            <View style={styles.head}>
              <View style={[styles.medallion, { borderColor: palette.inkSoft }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={[styles.medallionText, { color: palette.ink }]}>{arabicDigits(verse)}</Text>
              </View>
              <Text style={[styles.ref, { color: palette.inkSoft }]}>{verseKey}</Text>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={onClose} style={styles.iconButton}>
                <Icon name="close" color={palette.ink} size={18} />
              </Pressable>
            </View>
            <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} bounces={false}>
              {t.loading ? (
                <View testID="translation-card-loading" style={[styles.shimmer, { backgroundColor: palette.active }]} />
              ) : t.text ? (
                <Animated.View key={verseKey} entering={reduceMotion ? undefined : FadeIn.duration(220)}>
                  <Text style={[styles.body, { color: palette.ink }]}>{t.text}</Text>
                  {!!t.source && <Text style={[styles.source, { color: palette.inkSoft }]}>{t.source}</Text>}
                </Animated.View>
              ) : (
                <Text style={[styles.body, { color: palette.inkSoft }]}>{copy.translationCardUnavailable}</Text>
              )}
            </ScrollView>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamShare} onPress={() => share(verseKey)} style={[styles.action, { backgroundColor: palette.active }]}>
                <Icon name="share" color={palette.ink} size={17} />
                <Text style={[styles.actionText, { color: palette.ink }]}>{copy.freeroamShare}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={copy.tafsir} onPress={openTafsir} style={[styles.action, { backgroundColor: palette.active }]}>
                <Icon name="tafsir" color={palette.ink} size={17} />
                <Text style={[styles.actionText, { color: palette.ink }]}>{copy.tafsir}</Text>
              </Pressable>
            </View>
          </Animated.View>
        </GestureDetector>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  rider: { position: 'absolute', top: 0, left: 0, right: 0 },
  round: { borderRadius: 24, overflow: 'hidden' },
  card: {
    marginHorizontal: 14,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    gap: 8,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  tail: {
    position: 'absolute',
    left: '50%',
    marginLeft: -9,
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medallion: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  medallionText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  ref: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4 },
  iconButton: { marginLeft: 'auto', minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 0 },
  body: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24 },
  source: { fontFamily: 'Inter-Medium', fontSize: 12, marginTop: 8 },
  shimmer: { height: 56, borderRadius: 10 },
  actions: { flexDirection: 'row', gap: 8, marginTop: 2 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: 999 },
  actionText: { fontFamily: 'Inter-Medium', fontSize: 14 },
  veilTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  veilBottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
});
