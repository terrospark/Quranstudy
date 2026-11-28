/**
 * PROTOTYPE, throw away. Three ways the Free roam Translation card could look, switchable with
 * `?variant=A|B|C` on /reader/[chapter] (or the floating bar at the top in dev builds).
 * Question: how should one ayah's Translation appear over the Mushaf without moving the Arabic?
 *   A  Medallion bloom: a glass card grows out of the tapped ayah, pinned to it as you scroll.
 *   B  Subtitle strip: the meaning sits docked above the bar like film subtitles; nothing covers the page.
 *   C  Spotlight veil: the page dims around the ayah's band and the meaning is set large in the dark.
 *   D  A + C: the page dims around the ayah and the glass card blooms out of it.
 */
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BlurView } from 'expo-blur';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  LinearTransition,
  ZoomIn,
  ZoomOut,
  useAnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';
import { useVerses } from '../../../api/queries';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { translationForDisplay } from '../VerseTile';
import { useReaderSettings } from '../readerSettings';
import type { ChromePalette } from './chromePalette';

export type CardVariant = 'A' | 'B' | 'C' | 'D';
const VARIANTS: CardVariant[] = ['A', 'B', 'C', 'D'];
const NAMES: Record<CardVariant, string> = { A: 'Medallion bloom', B: 'Subtitle strip', C: 'Spotlight veil', D: 'Bloom in the spotlight' };

export function useCardVariant(): CardVariant {
  // Test mocks of expo-router leave this out; the prototype then shows variant A.
  const { variant } = typeof useLocalSearchParams === 'function' ? useLocalSearchParams<{ variant?: string }>() : { variant: undefined };
  return VARIANTS.includes(variant as CardVariant) ? (variant as CardVariant) : 'A';
}

const arabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

export interface CardProps {
  verseKey: string;
  palette: ChromePalette;
  /** Page colours, so the card can sit on paper or ink. */
  page: string;
  ink: string;
  isDark: boolean;
  /** Screen y the ayah was tapped at, and the scroll offset then; null for the Ayah in view. */
  anchorY: number | null;
  scrollAtOpen: number;
  scrollY: SharedValue<number>;
  headerBottom: number;
  barTop: number;
  onClose: () => void;
  onShare: () => void;
}

function useTranslation(verseKey: string) {
  const [chapter, verse] = verseKey.split(':').map(Number);
  const translationId = useReaderSettings((s) => s.translationId);
  const query = useVerses(chapter, translationId);
  const v = query.data?.find((x) => x.verseNumber === verse);
  const t = v?.translations?.[0];
  return {
    loading: query.isLoading,
    text: t ? translationForDisplay(t.text) : null,
    source: t?.resourceName ?? '',
    verse,
  };
}

function Body({ verseKey, ink, soft, size = 16 }: { verseKey: string; ink: string; soft: string; size?: number }) {
  const t = useTranslation(verseKey);
  if (t.loading) return <View style={[styles.shimmer, { backgroundColor: soft }]} />;
  if (!t.text) return <Text style={[styles.body, { color: ink, fontSize: size }]}>Translation unavailable offline</Text>;
  return (
    <Animated.View key={verseKey} entering={FadeIn.duration(260)} exiting={FadeOut.duration(120)}>
      <Text style={[styles.body, { color: ink, fontSize: size, lineHeight: size * 1.5 }]}>{t.text}</Text>
      <Text style={[styles.source, { color: soft }]}>{t.source}</Text>
    </Animated.View>
  );
}

function Actions({ ink, onShare, verseKey }: { ink: string; onShare: () => void; verseKey: string }) {
  return (
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={onShare} style={styles.action}>
        <Icon name="share" color={ink} size={18} />
        <Text style={[styles.actionText, { color: ink }]}>Share</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Tafsir"
        onPress={() => router.push(`/reader/tafsir?key=${verseKey}` as never)}
        style={styles.action}
      >
        <Icon name="tafsir" color={ink} size={18} />
        <Text style={[styles.actionText, { color: ink }]}>Tafsir</Text>
      </Pressable>
    </View>
  );
}

function Medallion({ verseKey, color, ink }: { verseKey: string; color: string; ink: string }) {
  const verse = Number(verseKey.split(':')[1]);
  return (
    <View style={[styles.medallion, { borderColor: color }]}>
      <Text style={[styles.medallionText, { color: ink }]}>{arabicDigits(verse)}</Text>
    </View>
  );
}

/** A: a glass card grows out of the tapped ayah and rides with it as the page scrolls. */
function VariantA(p: CardProps) {
  const { height } = useWindowDimensions();
  const maxH = height * 0.4;
  // Opens under the ayah when there is room, over it when the ayah is low on screen.
  const y0 = p.anchorY ?? p.headerBottom + 40;
  const below = y0 + maxH + 40 < p.barTop;
  const ride = useAnimatedStyle(() => {
    const y = y0 - (p.scrollY.value - p.scrollAtOpen);
    return { transform: [{ translateY: below ? y + 28 : y - 28 - maxH }] };
  }, [y0, below, maxH]);
  return (
    <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, ride]}>
      <Animated.View
        entering={ZoomIn.springify().damping(16).stiffness(180)}
        exiting={ZoomOut.duration(160)}
        layout={LinearTransition.springify().damping(18)}
        style={[styles.bloom, { maxHeight: maxH, marginTop: below ? 0 : 'auto' as never }]}
      >
        <BlurView intensity={40} tint={p.palette.scheme} style={[StyleSheet.absoluteFill, styles.round]} />
        <View style={[StyleSheet.absoluteFill, styles.round, { backgroundColor: p.palette.strip, opacity: 0.82 }]} />
        <View style={[styles.tail, below ? styles.tailUp : styles.tailDown, { borderBottomColor: below ? p.palette.strip : 'transparent', borderTopColor: below ? 'transparent' : p.palette.strip }]} />
        <View style={styles.bloomHead}>
          <Medallion verseKey={p.verseKey} color={p.palette.active} ink={p.palette.ink} />
          <Text style={[styles.ref, { color: p.palette.inkSoft }]}>{p.verseKey}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={p.onClose} hitSlop={12} style={styles.close}>
            <Icon name="close" color={p.palette.ink} size={18} />
          </Pressable>
        </View>
        <ScrollView style={{ maxHeight: maxH - 110 }} showsVerticalScrollIndicator={false}>
          <Body verseKey={p.verseKey} ink={p.palette.ink} soft={p.palette.inkSoft} />
        </ScrollView>
        <Actions ink={p.palette.ink} onShare={p.onShare} verseKey={p.verseKey} />
      </Animated.View>
    </Animated.View>
  );
}

/** B: subtitles. The page is never covered; the meaning waits above the bar and swaps as you move on. */
function VariantB(p: CardProps) {
  const { height } = useWindowDimensions();
  return (
    <Animated.View
      entering={FadeInDown.duration(280).easing(Easing.out(Easing.cubic))}
      exiting={FadeOutDown.duration(180)}
      style={[styles.subtitle, { bottom: height - p.barTop + 10, maxHeight: height * 0.3 }]}
    >
      <View style={[StyleSheet.absoluteFill, styles.subtitleBg, { backgroundColor: p.isDark ? 'rgba(0,0,0,0.72)' : 'rgba(18,22,20,0.78)' }]} />
      <View style={styles.subtitleRow}>
        <View style={[styles.bar, { backgroundColor: p.palette.active }]} />
        <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
          <Text style={[styles.ref, { color: 'rgba(255,255,255,0.6)' }]}>{p.verseKey}</Text>
          <Body verseKey={p.verseKey} ink="#FFFFFF" soft="rgba(255,255,255,0.55)" size={17} />
        </ScrollView>
        <View style={styles.subtitleSide}>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={p.onClose} hitSlop={12}>
            <Icon name="close" color="#FFFFFF" size={18} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={p.onShare} hitSlop={12}>
            <Icon name="share" color="#FFFFFF" size={18} />
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

/** The page dimmed above and below the ayah's band; the band rides with the page as it scrolls. */
function Veil({ p, y0, strength = 1 }: { p: CardProps; y0: number; strength?: number }) {
  const band = 120;
  const top = useAnimatedStyle(() => ({ height: Math.max(0, y0 - band / 2 - (p.scrollY.value - p.scrollAtOpen)) }), [y0]);
  const bottom = useAnimatedStyle(() => ({ top: Math.max(0, y0 + band / 2 - (p.scrollY.value - p.scrollAtOpen)) }), [y0]);
  const veil = p.isDark ? `rgba(0,0,0,${0.72 * strength})` : `rgba(250,247,238,${0.9 * strength})`;
  return (
    <Animated.View entering={FadeIn.duration(320)} exiting={FadeOut.duration(200)} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.veilTop, { backgroundColor: veil }, top]} />
      <Animated.View style={[styles.veilBottom, { backgroundColor: veil }, bottom]} />
    </Animated.View>
  );
}

/** D: A inside C. The page falls quiet around the ayah and the glass card blooms from it. */
function VariantD(p: CardProps) {
  const y0 = p.anchorY ?? p.headerBottom + 40;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Veil p={p} y0={y0} strength={0.75} />
      <VariantA {...p} />
    </View>
  );
}

/** C: the page dims around the ayah's band and the meaning is set large in the darkened half. */
function VariantC(p: CardProps) {
  const { height } = useWindowDimensions();
  const y0 = p.anchorY ?? p.headerBottom + 60;
  const textInTop = y0 > height / 2;
  return (
    <Animated.View entering={FadeIn.duration(320)} exiting={FadeOut.duration(200)} pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      <Veil p={p} y0={y0} />
      <Animated.View
        entering={FadeInDown.delay(120).duration(360)}
        style={[styles.spot, textInTop ? { top: p.headerBottom + 12 } : { bottom: height - p.barTop + 12 }, { maxHeight: height * 0.36 }]}
      >
        <View style={styles.spotHead}>
          <Medallion verseKey={p.verseKey} color={p.palette.active} ink={p.ink} />
          <View style={{ flex: 1 }} />
          <Pressable accessibilityRole="button" accessibilityLabel="Share" onPress={p.onShare} hitSlop={12} style={styles.close}>
            <Icon name="share" color={p.ink} size={18} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={p.onClose} hitSlop={12} style={styles.close}>
            <Icon name="close" color={p.ink} size={18} />
          </Pressable>
        </View>
        <ScrollView showsVerticalScrollIndicator={false}>
          <Body verseKey={p.verseKey} ink={p.ink} soft={p.isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.45)'} size={21} />
        </ScrollView>
      </Animated.View>
    </Animated.View>
  );
}

export function TranslationCardPrototype(props: CardProps & { variant: CardVariant }) {
  const { variant, ...p } = props;
  if (variant === 'B') return <VariantB {...p} />;
  if (variant === 'C') return <VariantC {...p} />;
  if (variant === 'D') return <VariantD {...p} />;
  return <VariantA {...p} />;
}

/** Dev-only pill at the top centre: ‹ A (Medallion bloom) ›. Not part of the design being judged. */
export function PrototypeSwitcher({ top }: { top: number }) {
  const current = useCardVariant();
  if (!__DEV__) return null;
  const go = (step: number) => {
    const i = (VARIANTS.indexOf(current) + step + VARIANTS.length) % VARIANTS.length;
    router.setParams({ variant: VARIANTS[i] });
  };
  return (
    <View style={[styles.switcher, { top }]}>
      <Pressable onPress={() => go(-1)} hitSlop={10} style={styles.switchArrow}>
        <Text style={styles.switchText}>‹</Text>
      </Pressable>
      <Text style={styles.switchText}>{`${current} (${NAMES[current]})`}</Text>
      <Pressable onPress={() => go(1)} hitSlop={10} style={styles.switchArrow}>
        <Text style={styles.switchText}>›</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  round: { borderRadius: 22, overflow: 'hidden' },
  bloom: { marginHorizontal: 16, borderRadius: 22, padding: 16, gap: 10, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  tail: { position: 'absolute', left: '50%', marginLeft: -9, width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  tailUp: { top: -9, borderBottomWidth: 9 },
  tailDown: { bottom: -9, borderTopWidth: 9 },
  bloomHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  medallion: { width: 34, height: 34, borderRadius: 17, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  medallionText: { fontSize: 15, fontFamily: 'Inter-SemiBold' },
  ref: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4 },
  close: { marginLeft: 'auto', minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  body: { fontFamily: 'Inter-Regular' },
  source: { fontFamily: 'Inter-Medium', fontSize: 12, marginTop: 8 },
  shimmer: { height: 56, borderRadius: 10, opacity: 0.35 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 12 },
  actionText: { fontFamily: 'Inter-Medium', fontSize: 14 },
  subtitle: { position: 'absolute', left: 12, right: 12 },
  subtitleBg: { borderRadius: 16 },
  subtitleRow: { flexDirection: 'row', gap: 12, padding: 14 },
  bar: { width: 3, borderRadius: 2 },
  subtitleSide: { justifyContent: 'space-between', alignItems: 'center', gap: 14 },
  veilTop: { position: 'absolute', top: 0, left: 0, right: 0 },
  veilBottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  spot: { position: 'absolute', left: 24, right: 24, gap: 10 },
  spotHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  switcher: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, borderRadius: 999, backgroundColor: '#FF2D55', zIndex: 99, elevation: 20 },
  switchArrow: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  switchText: { color: '#FFFFFF', fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
