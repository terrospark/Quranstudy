import { memo, useCallback, useMemo, useState } from 'react';
import { router } from '../../src/navigation/router';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { copy } from '../../src/copy';
import { FilledStar, PrayerGuard } from '../../src/features/adhkar/AdhkarCard';
import { HISN } from '../../src/features/adhkar/hisn.generated';
import { adhkarDay, CH_MORNING_EVENING, chapterTitleEn, chaptersDone, slotsDone } from '../../src/features/adhkar/logic';
import { ArchFrame, BeadString, StarMedallion, archCap } from '../../src/features/adhkar/ornament';
import { searchChapters } from '../../src/features/adhkar/search';
import type { HisnChapter } from '../../src/features/adhkar/types';
import { useAdhkarCard, useAdhkarCardAt, useOwnPrayer, type AdhkarCardState } from '../../src/features/adhkar/useAdhkarCard';
import { AR, arLine } from '../../src/features/grammar/arabicFace';
import { HeaderIconButton } from '../../src/features/settings/SettingsParts';
import { haptics } from '../../src/haptics';
import { useLanguageCode } from '../../src/i18n/store';
import { isRtl } from '../../src/i18n/language';
import { localDay, useAdhkar } from '../../src/state/adhkar';
import { radius, size, space, text } from '../../src/theme/scale';
import { useJariya } from '../../src/theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../src/theme/type';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { Icon } from '../../src/ui/icons';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Column } from '../../src/ui/primitives/Column';
import { useLayout } from '../../src/ui/primitives/useLayout';

// A stack screen above the tabs, opened from the Today card.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** A chapter's place in the book, counted from 1: the number a printed contents page gives it. */
const BOOK_NUMBER = new Map(HISN.map((c, i) => [c.id, i + 1]));

const AR_TITLE = 20;
const AR_TITLE_LEAD = 22;
const AR_BOOK = 34;
/**
 * The number column at 1x text, wide enough for "132" in the display face; it grows with the text
 * size (capped where the text stops growing) so the number stays on one line and every title, and
 * the divider under it, starts at the same edge.
 */
const NUMBER_WIDTH = 40;
const numberWidth = (fontScale: number) => NUMBER_WIDTH * Math.min(Math.max(fontScale, 1), MAX_FONT_SCALE);

type Entry =
  | { kind: 'heading'; key: string; favourites: true }
  | { kind: 'heading'; key: string; favourites: false; count: number }
  | { kind: 'favs'; key: string; chapters: HisnChapter[] }
  | { kind: 'row'; key: string; chapter: HisnChapter; first: boolean; note?: string }
  | { kind: 'empty'; key: string };

/**
 * Ḥiṣn al-Muslim as the contents page of a well-printed book: its name standing in an arched
 * doorway, a search field, the part that fits this hour, the Learner's favourites as a row of small
 * doorways (in book order), then every chapter with its number in a star, its English and Arabic
 * titles and how many adhkar it holds. A row opens the chapter; the star beside it keeps it among
 * the favourites; a chapter read right through today wears a filled star.
 *
 * The prayer clock ticks twice a minute. Only the day it gives reaches the page, so a tick redraws
 * nothing here but the one card that follows the hour.
 */
export default function AdhkarBook() {
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<BookByCalendar />}>
      <BookByPrayer />
    </PrayerGuard>
  );
}

function BookByPrayer() {
  const { times, now } = useOwnPrayer();
  return <BookView day={adhkarDay(now, times)} />;
}

function BookByCalendar() {
  return <BookView day={adhkarDay(new Date(), null)} />;
}

const BookView = memo(function BookView({ day }: { day: string }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const code = useLanguageCode();
  const ar = code === 'ar';
  const rtl = isRtl(code);
  const favourites = useAdhkar((s) => s.favourites);
  const toggleFavourite = useAdhkar((s) => s.toggleFavourite);
  // A string, so a bead counted in a chapter redraws this list only when a chapter becomes done.
  const doneIds = useAdhkar((s) => chaptersDone(s.progress, day).join(','));
  // Chapter 27's two marks, as a two-letter string so a tap that finishes neither redraws nothing.
  const slotMarks = useAdhkar((s) => {
    const d = slotsDone(s.progress, day);
    return `${d.morning ? 1 : 0}${d.evening ? 1 : 0}`;
  });
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  const entries = useMemo<Entry[]>(() => {
    const found = searchChapters(HISN, query);
    const out: Entry[] = [];
    const saved = new Set(favourites);
    const favChapters = searching ? [] : HISN.filter((c) => saved.has(c.id));
    if (favChapters.length > 0) {
      out.push({ kind: 'heading', key: 'h-fav', favourites: true });
      out.push({ kind: 'favs', key: 'favs', chapters: favChapters });
    }
    if (found.length === 0) {
      out.push({ kind: 'empty', key: 'empty' });
      return out;
    }
    out.push({ kind: 'heading', key: 'h-all', favourites: false, count: found.length });
    found.forEach((m, i) =>
      out.push({
        kind: 'row',
        key: `all-${m.chapter.id}`,
        chapter: m.chapter,
        first: i === 0,
        // Why a chapter whose title does not hold the query is here.
        note: m.field === 'arabic' ? copy.adhkar.inArabicText : m.snippet,
      }),
    );
    return out;
  }, [query, searching, favourites]);

  const saved = useMemo(() => new Set(favourites), [favourites]);
  const done = useMemo(() => new Set(doneIds === '' ? [] : doneIds.split(',').map(Number)), [doneIds]);

  const renderItem = useCallback(
    ({ item }: { item: Entry }) => {
      if (item.kind === 'heading') {
        const title = item.favourites ? copy.adhkar.favourites : copy.adhkar.chapters(item.count);
        return <SectionHeading title={title} favourites={item.favourites} />;
      }
      if (item.kind === 'empty') {
        return (
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.empty, { color: j.soft }]}>
            {copy.adhkar.noMatches}
          </Text>
        );
      }
      if (item.kind === 'favs') return <Favourites chapters={item.chapters} ar={ar} onToggle={toggleFavourite} />;
      return (
        <ChapterRow
          chapter={item.chapter}
          first={item.first}
          note={item.note}
          ar={ar}
          favourite={saved.has(item.chapter.id)}
          done={done.has(item.chapter.id)}
          slots={item.chapter.id === CH_MORNING_EVENING ? slotMarks : undefined}
          onToggle={toggleFavourite}
        />
      );
    },
    [ar, saved, done, slotMarks, toggleFavourite, j.soft],
  );

  return (
    <LargeTitle
      title={copy.adhkar.bookTitle}
      header={<BookHeader ar={ar} />}
      top={<HeaderIconButton testID="adhkar-back" icon={rtl ? 'chevron' : 'back'} mirror={false} label={copy.adhkar.back} onPress={leave} />}
      bottomInset={insets.bottom}
      // The page scrolls (the list does not), so the page is what keeps a tap under the keyboard.
      keyboardShouldPersistTaps="handled"
    >
      <Column style={{ direction: rtl ? 'rtl' : 'ltr' }}>
        <SearchField value={query} onChange={setQuery} />
        {searching ? null : <ForNow />}
        {/* The page scrolls, not the list: it renders in batches so the first screenful comes at once. */}
        <FlatList
          data={entries}
          keyExtractor={(e) => e.key}
          renderItem={renderItem}
          scrollEnabled={false}
          initialNumToRender={16}
          maxToRenderPerBatch={24}
          // The copy is read as each cell draws, so a change of interface language redraws them.
          extraData={code}
        />
      </Column>
    </LargeTitle>
  );
});

/** The frame's width at 1x text; it grows with the text so the name still stands inside it. */
const FRAME_WIDTH = 248;

/** The title page: the book's name in Arabic in an arched doorway, and in English unless the interface is Arabic. */
function BookHeader({ ar }: { ar: boolean }) {
  const j = useJariya();
  const { columnWidth } = useLayout();
  const grow = Math.min(Math.max(useWindowDimensions().fontScale, 1), 1.5);
  const width = Math.round(Math.min(columnWidth, FRAME_WIDTH * grow));
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={copy.adhkar.bookTitle} style={styles.header}>
      <ArchFrame width={width} height={Math.round(width * 0.7)}>
        <Text
          accessibilityLanguage="ar"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.bookAr, { color: j.ink, fontSize: AR_BOOK, lineHeight: arLine(AR_BOOK) }]}
        >
          {copy.adhkar.bookTitleAr}
        </Text>
      </ArchFrame>
      {ar ? null : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.bookEn, { color: j.soft }]}>
          {copy.adhkar.bookTitle}
        </Text>
      )}
    </View>
  );
}

/**
 * The part of the book this hour calls for (or, with nothing to go by, the chapter last opened),
 * one tap away with its beads. It follows the prayer clock by itself so the list never has to.
 */
function ForNow() {
  return (
    <PrayerGuard key={localDay(new Date())} fallback={<ForNowByCalendar />}>
      <ForNowByPrayer />
    </PrayerGuard>
  );
}

function ForNowByPrayer() {
  return <ForNowCard card={useAdhkarCard()} />;
}

function ForNowByCalendar() {
  return <ForNowCard card={useAdhkarCardAt(null, new Date())} />;
}

function ForNowCard({ card }: { card: AdhkarCardState }) {
  const j = useJariya();
  if (card.kind === 'book' || !card.beads) return null;
  const eyebrow = card.kind === 'last' ? copy.adhkar.lastOpened : copy.adhkar.forNow;
  return (
    <Pressable
      testID="adhkar-for-now"
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow}${card.ar ? '،' : ','} ${card.line}`}
      onPress={() => {
        void haptics.select();
        card.open();
      }}
      style={({ pressed }) => [styles.forNow, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
    >
      <View style={styles.forNowRow}>
        <View style={styles.titles}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.goldText }]}>
            {eyebrow}
          </Text>
          <View style={styles.forNowLine}>
            {card.done ? <Icon name="check" color={j.accent} size={16} /> : null}
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.forNowText, { color: j.ink }]}>
              {card.line}
            </Text>
          </View>
        </View>
        <Icon name={card.rtl ? 'back' : 'chevron'} mirror={false} color={j.muted} size={20} />
      </View>
      <BeadString total={card.beads.total} done={card.beads.done} testID="adhkar-for-now-beads" />
    </Pressable>
  );
}

function SearchField({ value, onChange }: { value: string; onChange: (next: string) => void }) {
  const j = useJariya();
  return (
    <View style={[styles.find, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Icon name="search" color={j.soft} size={20} />
      <TextInput
        testID="adhkar-search"
        accessibilityLabel={copy.adhkar.search}
        placeholder={copy.adhkar.search}
        placeholderTextColor={j.soft}
        value={value}
        onChangeText={onChange}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.findInput, { color: j.ink }]}
      />
      {value ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.clearSearch}
          hitSlop={8}
          onPress={() => onChange('')}
          style={styles.findClear}
        >
          <Icon name="close" color={j.soft} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

function SectionHeading({ title, favourites }: { title: string; favourites: boolean }) {
  const j = useJariya();
  return (
    <View style={styles.heading}>
      {favourites ? <FilledStar color={j.goldText} size={14} /> : null}
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.headingText, { color: favourites ? j.goldText : j.muted }]}>
        {title}
      </Text>
    </View>
  );
}

const TILE_GAP = space.md;
const TILE_CAP = 40;

/** The favourites as doorways side by side: two to a row on a phone, three on a wide page, one at very large text. */
const Favourites = memo(function Favourites({ chapters, ar, onToggle }: { chapters: HisnChapter[]; ar: boolean; onToggle: (id: number) => void }) {
  const { columnWidth } = useLayout();
  const { fontScale } = useWindowDimensions();
  const columns = columnWidth >= 560 ? 3 : fontScale > 1.5 ? 1 : 2;
  const width = Math.floor((columnWidth - TILE_GAP * (columns - 1)) / columns);
  return (
    <View style={styles.tiles}>
      {chapters.map((c) => (
        <FavouriteTile key={c.id} chapter={c} ar={ar} width={width} onToggle={onToggle} />
      ))}
    </View>
  );
});

/**
 * One favourite: a pointed arch over the chapter's number, its title in the interface's language
 * and its count. The tile opens the chapter; the small star in its corner lets it go.
 */
const FavouriteTile = memo(function FavouriteTile({
  chapter,
  ar,
  width,
  onToggle,
}: {
  chapter: HisnChapter;
  ar: boolean;
  width: number;
  onToggle: (id: number) => void;
}) {
  const j = useJariya();
  const n = BOOK_NUMBER.get(chapter.id) ?? 0;
  const en = chapterTitleEn(chapter);
  const items = copy.adhkar.items(chapter.items.length);
  const cap = useMemo(() => archCap(width, TILE_CAP, 0.5), [width]);
  const open = () => {
    void haptics.select();
    router.push({ pathname: '/adhkar/[id]', params: { id: String(chapter.id) } });
  };
  return (
    <View testID={`adhkar-row-fav-${chapter.id}`} style={{ width }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.adhkar.chapterRow(n, ar ? chapter.titleAr : en, items)}
        onPress={open}
        style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
      >
        <Svg width={width} height={TILE_CAP} accessible={false} importantForAccessibility="no-hide-descendants">
          <Path d={cap} fill={j.card} stroke={j.cardBorder} strokeWidth={1} />
        </Svg>
        <View style={[styles.tileBody, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileNumber, { color: j.goldText }]}>
            {String(n)}
          </Text>
          {ar ? (
            <Text
              accessibilityLanguage="ar"
              numberOfLines={2}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.titleAr, { color: j.ink, fontSize: AR_TITLE, lineHeight: arLine(AR_TITLE) }]}
            >
              {chapter.titleAr}
            </Text>
          ) : (
            <Text accessibilityLanguage="en" numberOfLines={3} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileTitle, { color: j.ink }]}>
              {en}
            </Text>
          )}
          <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileCount, { color: j.muted }]}>
            {items}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.adhkar.favouriteRemove}
        accessibilityState={{ selected: true }}
        onPress={() => {
          void haptics.select();
          onToggle(chapter.id);
        }}
        style={({ pressed }) => [styles.tileStar, pressed && styles.pressed]}
      >
        <FilledStar color={j.goldText} size={16} />
      </Pressable>
    </View>
  );
});

/**
 * One line of the contents: the chapter's number in its star (filled, with a tick, once the chapter
 * has been read through today), its titles (Arabic first in the Arabic interface) and its count,
 * then the favourite star as its own button so each reads on its own.
 */
const ChapterRow = memo(function ChapterRow({
  chapter,
  first,
  note,
  ar,
  favourite,
  done,
  slots,
  onToggle,
}: {
  chapter: HisnChapter;
  first: boolean;
  note?: string;
  ar: boolean;
  favourite: boolean;
  done: boolean;
  /** Chapter 27 only: whether its morning and evening adhkar are done today, as "10", "01"… */
  slots?: string;
  onToggle: (id: number) => void;
}) {
  const j = useJariya();
  const n = BOOK_NUMBER.get(chapter.id) ?? 0;
  const numberW = numberWidth(useWindowDimensions().fontScale);
  const en = chapterTitleEn(chapter);
  const items = copy.adhkar.items(chapter.items.length);
  const morningDone = slots?.[0] === '1';
  const eveningDone = slots?.[1] === '1';
  const label =
    copy.adhkar.chapterRow(n, ar ? chapter.titleAr : en, items) +
    (note ? `. ${note}` : '') +
    (morningDone ? `. ${copy.adhkar.slotDone(copy.adhkar.slotMorning)}` : '') +
    (eveningDone ? `. ${copy.adhkar.slotDone(copy.adhkar.slotEvening)}` : '');
  const arSize = ar ? AR_TITLE_LEAD : AR_TITLE;
  const arabic = (
    <Text
      accessibilityLanguage="ar"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.titleAr, { color: ar ? j.ink : j.soft, fontSize: arSize, lineHeight: arLine(arSize) }]}
    >
      {chapter.titleAr}
    </Text>
  );
  const english = (
    <Text
      accessibilityLanguage="en"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[ar ? styles.titleEnQuiet : styles.titleEn, { color: ar ? j.muted : j.ink }]}
    >
      {en}
    </Text>
  );
  // What the search found in this chapter, when its title is not what matched.
  const found = note ? (
    <Text
      testID="adhkar-row-note"
      numberOfLines={2}
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.note, { color: j.muted }, note === copy.adhkar.inArabicText && styles.noteStart]}
    >
      {note}
    </Text>
  ) : null;
  const open = () => {
    void haptics.select();
    router.push({ pathname: '/adhkar/[id]', params: { id: String(chapter.id) } });
  };
  return (
    <View testID={`adhkar-row-all-${chapter.id}`}>
      {first ? null : <View testID="adhkar-divider" style={[styles.divider, { backgroundColor: j.glassEdge, marginStart: numberW + space.md }]} />}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={done ? copy.adhkar.rowDone(label) : label}
          onPress={open}
          style={({ pressed }) => [styles.rowButton, pressed && styles.pressed]}
        >
          {/* A square as wide as the number column, the number in the middle of its star. */}
          <View style={[styles.numberBox, { width: numberW, height: numberW }]}>
            <StarMedallion size={numberW} done={done} />
            <Text testID="adhkar-number" numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.goldText }]}>
              {String(n)}
            </Text>
            {done ? (
              <View testID="adhkar-row-done" style={[styles.doneBadge, { backgroundColor: j.goldText, borderColor: j.bg }]}>
                <Icon name="check" color={j.bg} size={9} />
              </View>
            ) : null}
          </View>
          <View style={styles.titles}>
            {ar ? arabic : english}
            {ar ? null : found}
            {ar ? english : arabic}
            {ar ? found : null}
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: j.muted }]}>
              {items}
            </Text>
            {slots === undefined ? null : (
              <View testID="adhkar-row-slots" style={styles.slots}>
                <SlotMark id="morning" label={copy.adhkar.slotMorning} done={morningDone} />
                <SlotMark id="evening" label={copy.adhkar.slotEvening} done={eveningDone} />
              </View>
            )}
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favourite ? copy.adhkar.favouriteRemove : copy.adhkar.favouriteAdd}
          accessibilityState={{ selected: favourite }}
          hitSlop={4}
          onPress={() => {
            void haptics.select();
            onToggle(chapter.id);
          }}
          style={({ pressed }) => [styles.star, pressed && styles.pressed]}
        >
          {favourite ? <FilledStar color={j.goldText} size={20} /> : <Icon name="star" color={j.muted} size={20} />}
        </Pressable>
      </View>
    </View>
  );
});

/** One of chapter 27's two marks: its name, with a tick once that part has been read through today. */
function SlotMark({ id, label, done }: { id: 'morning' | 'evening'; label: string; done: boolean }) {
  const j = useJariya();
  return (
    <View testID={`adhkar-slot-${id}`} style={styles.slot}>
      {done ? <Icon name="check" color={j.goldText} size={12} /> : null}
      <Text
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.slotText, { color: done ? j.goldText : j.muted, fontFamily: done ? typeTokens.uiMedium : typeTokens.ui }]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.xs, paddingBottom: space.lg },
  bookAr: { alignSelf: 'stretch', fontFamily: AR, textAlign: 'center', writingDirection: 'rtl' },
  bookEn: { fontFamily: typeTokens.display, ...text.subhead, textAlign: 'center' },
  find: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: radius.card,
    borderWidth: 1,
    marginBottom: space.sm,
  },
  findInput: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: typeTokens.ui, fontSize: size.subhead },
  findClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -space.md },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xxl, paddingBottom: space.sm },
  headingText: { fontFamily: typeTokens.uiMedium, ...text.footnote, letterSpacing: 0.4 },
  empty: { fontFamily: typeTokens.ui, ...text.subhead, textAlign: 'center', paddingVertical: space.xxl },
  divider: { height: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowButton: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.md, minHeight: 64 },
  pressed: { opacity: 0.72 },
  numberBox: { alignItems: 'center', justifyContent: 'center' },
  number: { fontFamily: typeTokens.display, ...text.subhead, ...numeric },
  doneBadge: {
    position: 'absolute',
    bottom: -2,
    end: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  forNow: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, paddingHorizontal: space.lg, paddingVertical: space.md, gap: space.md, marginTop: space.xs },
  forNowRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  forNowLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs + space.hair },
  forNowText: { flexShrink: 1, fontFamily: typeTokens.display, ...text.body },
  eyebrow: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.caption, letterSpacing: 0.6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP },
  tile: { flex: 1 },
  tileBody: {
    flex: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderBottomLeftRadius: radius.control,
    borderBottomRightRadius: radius.control,
    paddingHorizontal: space.md,
    paddingBottom: space.md,
    gap: space.xs,
  },
  tileNumber: { alignSelf: 'center', marginTop: -space.md, fontFamily: typeTokens.display, ...text.subhead, ...numeric },
  tileTitle: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.subhead },
  // Clear of the star in the tile's corner.
  tileCount: { alignSelf: 'flex-start', marginTop: 'auto', paddingEnd: space.section, fontFamily: typeTokens.ui, ...text.footnote },
  tileStar: { position: 'absolute', bottom: 0, end: 0, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  titles: { flex: 1, minWidth: 0 },
  // Each line sits at the start edge of the page's direction, whatever script it is in.
  titleEn: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.body },
  titleEnQuiet: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote, writingDirection: 'ltr' },
  titleAr: { alignSelf: 'flex-start', fontFamily: AR, writingDirection: 'rtl' },
  note: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote, writingDirection: 'ltr' },
  noteStart: { writingDirection: 'auto' },
  slots: { alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, marginTop: space.xs },
  slot: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  slotText: { ...text.footnote },
  count: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -space.sm },
});
