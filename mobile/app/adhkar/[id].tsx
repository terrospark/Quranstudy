import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { AccessibilityInfo, Animated, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { EightPointStar, FilledStar, PrayerGuard } from '../../src/features/adhkar/AdhkarCard';
import { DhikrPage } from '../../src/features/adhkar/DhikrPage';
import { adhkarDay, chapterById, chapterTitleEn, counterState, firstOpenIndex, slotFor, stepsFor, visibleItems } from '../../src/features/adhkar/logic';
import type { AdhkarSlot, HisnChapter } from '../../src/features/adhkar/types';
import { useOwnPrayer } from '../../src/features/adhkar/useAdhkarCard';
import { AR, arLine } from '../../src/features/grammar/arabicFace';
import { HeaderIconButton } from '../../src/features/settings/SettingsParts';
import { haptics } from '../../src/haptics';
import { isRtl } from '../../src/i18n/language';
import { useLanguageCode } from '../../src/i18n/store';
import { progressKey, translitShown, useAdhkar } from '../../src/state/adhkar';
import { useHydrated } from '../../src/state/useHydrated';
import { radius, size, space, text } from '../../src/theme/scale';
import { useJariya } from '../../src/theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../src/theme/type';
import { useA11y } from '../../src/ui/a11y';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { Icon } from '../../src/ui/icons';

/** A finished dhikr stays on screen this long, so the full ring is seen, before the page turns. */
const ADVANCE_MS = 400;
const AR_TITLE = 20;

const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/**
 * The way back, pointing the way the interface language reads. The screen sets its direction from
 * the language too, so both agree right after a language switch, before a restart flips the
 * native layout (which `Icon`'s own mirroring would follow).
 */
function BackButton() {
  const rtl = isRtl(useLanguageCode());
  return <HeaderIconButton testID="adhkar-back" icon={rtl ? 'chevron' : 'back'} mirror={false} label={copy.adhkar.back} onPress={leave} />;
}

/**
 * One chapter of Ḥiṣn al-Muslim, a dhikr to a page, with the bead counter under it. Opened from
 * the book (no slot: the whole chapter) or from the Today card (with the slot it suggested). An id
 * the book does not hold gets a calm page with the way back, never a crash.
 */
export default function AdhkarChapter() {
  const params = useLocalSearchParams<{ id?: string | string[]; slot?: string | string[] }>();
  const raw = params.id;
  const chapter = typeof raw === 'string' && /^\d+$/.test(raw) ? chapterById(Number(raw)) : undefined;
  if (!chapter) return <NotFound />;
  const slot = slotFor(chapter.id, params.slot);
  return (
    <PrayerGuard key={`${chapter.id}:${slot ?? ''}`} fallback={<WithoutPrayer chapter={chapter} slot={slot} />}>
      <WithPrayer chapter={chapter} slot={slot} />
    </PrayerGuard>
  );
}

/**
 * The adhkar day is fixed when the chapter opens, from the same honest prayer times as the Today
 * card (so both count the same progress), and kept until the screen is opened again: a chapter
 * open across Fajr keeps counting where it began.
 */
function WithPrayer({ chapter, slot }: { chapter: HisnChapter; slot: AdhkarSlot | null }) {
  const { times, now } = useOwnPrayer();
  const [day] = useState(() => adhkarDay(now, times));
  return <AfterStorage chapter={chapter} slot={slot} day={day} />;
}

/** The prayer data cannot be had: the calendar day, as the card's own fallback counts. */
function WithoutPrayer({ chapter, slot }: { chapter: HisnChapter; slot: AdhkarSlot | null }) {
  const [day] = useState(() => adhkarDay(new Date(), null));
  return <AfterStorage chapter={chapter} slot={slot} day={day} />;
}

/**
 * The page the Learner was on comes from saved progress, and opening records the chapter; both
 * wait until the device has read what it saved (a cold deep link can land first), so nothing is
 * written over it and the chapter never flashes its first page. Until then: the bare screen.
 */
function AfterStorage(props: { chapter: HisnChapter; slot: AdhkarSlot | null; day: string }) {
  const read = useHydrated(useAdhkar);
  return read ? <ChapterView {...props} /> : <Waiting />;
}

function Waiting() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const rtl = isRtl(useLanguageCode());
  return (
    <View testID="adhkar-waiting" style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom, direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <BackButton />
      </View>
    </View>
  );
}

const ChapterView = memo(function ChapterView({ chapter, slot, day }: { chapter: HisnChapter; slot: AdhkarSlot | null; day: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const code = useLanguageCode();
  const ar = code === 'ar';
  const { reduceMotion } = useA11y();
  const key = progressKey(day, chapter.id, slot);
  const [items] = useState(() => visibleItems(chapter, slot));
  const progress = useAdhkar((s) => s.progress[key]);
  const showTranslit = translitShown(useAdhkar((s) => s.showTranslit), code);
  const setShowTranslit = useAdhkar((s) => s.setShowTranslit);
  const favourite = useAdhkar((s) => s.favourites.includes(chapter.id));
  const toggleFavourite = useAdhkar((s) => s.toggleFavourite);
  const resetChapter = useAdhkar((s) => s.resetChapter);
  const [index, setIndex] = useState(() => firstOpenIndex(items, slot, useAdhkar.getState().progress[key] ?? {}));

  useEffect(() => {
    useAdhkar.getState().opened(chapter.id);
  }, [chapter.id]);

  // The pending turn after a finished dhikr: one at a time, and gone when the page changes or the screen closes.
  const turn = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelTurn = useCallback(() => {
    if (turn.current) clearTimeout(turn.current);
    turn.current = null;
  }, []);
  useEffect(() => cancelTurn, [index, cancelTurn]);

  // A new page fades in, unless motion is reduced; the first page is simply there.
  const [fade] = useState(() => new Animated.Value(1));
  const shown = useRef(index);
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    if (reduceMotion) return;
    fade.setValue(0.25);
    const anim = Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true });
    anim.start();
    return () => anim.stop();
  }, [index, reduceMotion, fade]);

  const item = items[index]!;
  const last = items.length - 1;
  const goTo = useCallback((next: number) => setIndex(Math.max(0, Math.min(last, next))), [last]);

  const onTap = useCallback(() => {
    const steps = stepsFor(item, slot);
    const taps = useAdhkar.getState().progress[key]?.[item.id] ?? 0;
    const before = counterState(steps, taps);
    if (before.done) return;
    useAdhkar.getState().tap(key, item.id);
    const after = counterState(steps, taps + 1);
    void haptics.select();
    if (after.done) {
      void haptics.success();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.counterDone);
      if (index >= last || turn.current) return;
      const from = index;
      if (reduceMotion) {
        setIndex(from + 1);
        return;
      }
      turn.current = setTimeout(() => {
        turn.current = null;
        setIndex((cur) => (cur === from ? from + 1 : cur));
      }, ADVANCE_MS);
    } else if (after.step !== before.step) {
      void haptics.tick();
      AccessibilityInfo.announceForAccessibility?.(copy.adhkar.step(after.step, after.steps));
    }
  }, [item, slot, key, index, last, reduceMotion]);

  const reset = () => {
    void haptics.select();
    cancelTurn();
    resetChapter(key);
    setIndex(0);
  };

  const title = ar ? chapter.titleAr : chapterTitleEn(chapter);
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom, direction: isRtl(code) ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <BackButton />
        <View accessible accessibilityRole="header" style={styles.titles}>
          <Text
            numberOfLines={2}
            accessibilityLanguage={ar ? 'ar' : undefined}
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={ar ? [styles.titleAr, { color: j.ink, fontSize: AR_TITLE, lineHeight: arLine(AR_TITLE) }] : [styles.title, { color: j.ink }]}
          >
            {title}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.ofN, { color: j.muted }]}>
            {copy.adhkar.ofN(index + 1, items.length)}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favourite ? copy.adhkar.favouriteRemove : copy.adhkar.favouriteAdd}
          accessibilityState={{ selected: favourite }}
          hitSlop={4}
          onPress={() => {
            void haptics.select();
            toggleFavourite(chapter.id);
          }}
          style={({ pressed }) => [styles.star, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
        >
          {favourite ? <FilledStar color={j.gold} size={20} /> : <Icon name="star" color={j.ink} size={20} />}
        </Pressable>
      </View>
      <Animated.View style={[styles.page, { opacity: fade }]}>
        <DhikrPage
          key={item.id}
          item={item}
          slot={slot}
          taps={progress?.[item.id] ?? 0}
          onTap={onTap}
          showTranslit={showTranslit}
          showMeaning={!ar}
          onPrevious={index > 0 ? () => goTo(index - 1) : null}
          onNext={index < last ? () => goTo(index + 1) : null}
          footer={
            <View style={styles.chips}>
              <Chip
                label={showTranslit ? copy.adhkar.translitHide : copy.adhkar.translitShow}
                selected={showTranslit}
                onPress={() => {
                  void haptics.select();
                  setShowTranslit(!showTranslit);
                }}
              />
              <Chip label={copy.adhkar.reset} onPress={reset} />
            </View>
          }
        />
      </Animated.View>
    </View>
  );
});

function Chip({ label, onPress, selected }: { label: string; onPress: () => void; selected?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, { borderColor: j.cardBorder, backgroundColor: selected ? j.tintFill : 'transparent' }, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: selected ? j.tintInk : j.soft }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** An id the book does not hold: said quietly, with the way to the book. */
function NotFound() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const rtl = isRtl(useLanguageCode());
  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom, direction: rtl ? 'rtl' : 'ltr' }]}>
      <View style={styles.header}>
        <BackButton />
      </View>
      <View style={styles.missing}>
        <EightPointStar size={26} />
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.missingText, { color: j.soft }]}>
          {copy.adhkar.notFound}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.toBook}
          onPress={() => router.replace('/adhkar')}
          style={({ pressed }) => [styles.toBook, { backgroundColor: j.buttonFill }, pressed && styles.pressed]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.toBookText, { color: j.buttonInk }]}>
            {copy.adhkar.toBook}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, minHeight: 60 },
  titles: { flex: 1, minWidth: 0, alignItems: 'center' },
  title: { fontFamily: typeTokens.uiMedium, ...text.subhead, textAlign: 'center' },
  titleAr: { fontFamily: AR, textAlign: 'center', writingDirection: 'rtl' },
  ofN: { fontFamily: typeTokens.ui, ...text.footnote, ...numeric },
  star: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  page: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.sm },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: typeTokens.uiMedium, fontSize: size.footnote, lineHeight: 18 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.lg, paddingHorizontal: space.xxl },
  missingText: { fontFamily: typeTokens.ui, ...text.body, textAlign: 'center' },
  toBook: { minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  toBookText: { fontFamily: typeTokens.uiMedium, ...text.body },
  pressed: { opacity: 0.72 },
});
