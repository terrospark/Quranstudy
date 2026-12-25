import { memo, useCallback, useMemo, useState } from 'react';
import { router } from '../../src/navigation/router';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedReaction, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { G, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { copy } from '../../src/copy';
import { FilledStar, PrayerGuard } from '../../src/features/adhkar/AdhkarCard';
import { GlyphPaths, KIND_GLYPH } from '../../src/features/adhkar/glyphs';
import { HISN } from '../../src/features/adhkar/hisn.generated';
import { adhkarDay, CH_MORNING_EVENING, chapterById, chapterTitleEn, chaptersDone, slotsDone, suggestAdhkar } from '../../src/features/adhkar/logic';
import { LacquerGround, Rosette, lacquerShadow, useLacquer } from '../../src/features/adhkar/Lacquer';
import { StarMedallion, starPath } from '../../src/features/adhkar/ornament';
import { searchChapters } from '../../src/features/adhkar/search';
import { SHELVES, shelfOf, type ShelfKey } from '../../src/features/adhkar/shelves';
import type { HisnChapter } from '../../src/features/adhkar/types';
import { useAdhkarCard, useAdhkarCardAt, useOwnPrayer, type AdhkarCardState } from '../../src/features/adhkar/useAdhkarCard';
import { BOOK_TEXT, BOOK_TITLE, bookTextLine, bookTitleLine } from '../../src/features/adhkar/bookFace';
import { haptics } from '../../src/haptics';
import { useLanguageCode } from '../../src/i18n/store';
import { isRtl } from '../../src/i18n/language';
import { localDay, useAdhkar } from '../../src/state/adhkar';
import { useAdhkarBook } from '../../src/state/adhkarBook';
import { withAlpha } from '../../src/theme/contrast';
import { GLOSS, mix } from '../../src/theme/lacquer';
import { size, space, text } from '../../src/theme/scale';
import { useJariya } from '../../src/theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../src/theme/type';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { Icon } from '../../src/ui/icons';
import { SegmentedControl } from '../../src/ui/native/SegmentedControl';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Column } from '../../src/ui/primitives/Column';
import { useLayout } from '../../src/ui/primitives/useLayout';
import { ScreenStatusBar } from '../../src/ui/ScreenStatusBar';

// A stack screen above the tabs, opened from the Today card.
const leave = () => (router.canGoBack() ? router.back() : router.replace('/today'));

/** A chapter's place in the book, counted from 1: the number a printed contents page gives it. */
const BOOK_NUMBER = new Map(HISN.map((c, i) => [c.id, i + 1]));

const AR_TITLE = 20;
const AR_TITLE_LEAD = 22;
const AR_BOOK = 44;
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
  | { kind: 'view'; key: string }
  | { kind: 'shelf'; key: string; shelf: ShelfKey; chapters: readonly number[]; expanded: boolean }
  | { kind: 'row'; key: string; chapter: HisnChapter; first: boolean; last: boolean; shelved: boolean; note?: string }
  | { kind: 'empty'; key: string };

/**
 * Ḥiṣn al-Muslim as the contents page of a finely bound book: its lacquered cover across the top of
 * the page with its name and the part that fits this hour, a search field over the cover's edge, the
 * Learner's favourites as cards with a ribbon (in book order), then every chapter with its number in a star, its English and Arabic
 * titles and how many adhkar it holds. A row opens the chapter; the star beside it keeps it among
 * the favourites; a chapter read right through today wears a filled star.
 *
 * The chapters sit on twelve shelves by moment of life ("Travel", "Food and fasting"…), the one
 * holding what this hour suggests open under a lacquered header and the rest closed; a switch under the favourites lays
 * them out in the book's own order instead. A search shows its finds as one plain list.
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
  const { times, now, approx } = useOwnPrayer();
  const lastOpened = useAdhkar((s) => s.lastOpened);
  const nowChapter = suggestAdhkar(times, now, lastOpened, { approx }).chapterId ?? null;
  return <BookView day={adhkarDay(now, times)} nowChapter={nowChapter} />;
}

function BookByCalendar() {
  const lastOpened = useAdhkar((s) => s.lastOpened);
  const nowChapter = suggestAdhkar(null, new Date(), lastOpened).chapterId ?? null;
  return <BookView day={adhkarDay(new Date(), null)} nowChapter={nowChapter} />;
}

/** The Learner's own opening and closing of shelves: a shelf not in here follows the hour. */
type Opened = Partial<Record<ShelfKey, boolean>>;

const BookView = memo(function BookView({ day, nowChapter }: { day: string; nowChapter: number | null }) {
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
  const arrangement = useAdhkarBook((s) => s.arrangement);
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';
  // The shelf that fits the hour when the book opened; it stays put while the page is open.
  const [nowShelf] = useState(() => shelfOf(nowChapter));
  const [opened, setOpened] = useState<Opened>({});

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
    if (!searching) out.push({ kind: 'view', key: 'view' });
    if (!searching && arrangement === 'moment') {
      for (const shelf of SHELVES) {
        const expanded = opened[shelf.key] ?? shelf.key === nowShelf;
        out.push({ kind: 'shelf', key: `shelf-${shelf.key}`, shelf: shelf.key, chapters: shelf.chapters, expanded });
        if (!expanded) continue;
        shelf.chapters.forEach((id, i) => {
          const chapter = chapterById(id);
          if (chapter) out.push({ kind: 'row', key: `row-${id}`, chapter, first: i === 0, last: i === shelf.chapters.length - 1, shelved: true });
        });
      }
      return out;
    }
    out.push({ kind: 'heading', key: 'h-all', favourites: false, count: found.length });
    found.forEach((m, i) =>
      out.push({
        kind: 'row',
        key: `all-${m.chapter.id}`,
        chapter: m.chapter,
        first: i === 0,
        last: i === found.length - 1,
        shelved: false,
        // Why a chapter whose title does not hold the query is here.
        note: m.field === 'arabic' ? copy.adhkar.inArabicText : m.snippet,
      }),
    );
    return out;
  }, [query, searching, favourites, arrangement, opened, nowShelf]);

  const toggleShelf = useCallback(
    (shelf: ShelfKey, expanded: boolean) => setOpened((o) => ({ ...o, [shelf]: !expanded })),
    [],
  );

  const saved = useMemo(() => new Set(favourites), [favourites]);
  const done = useMemo(() => new Set(doneIds === '' ? [] : doneIds.split(',').map(Number)), [doneIds]);

  const renderEntry = useCallback(
    (item: Entry) => {
      switch (item.kind) {
        case 'heading': {
          const title = item.favourites ? copy.adhkar.favourites : copy.adhkar.chapters(item.count);
          return <SectionHeading title={title} favourites={item.favourites} />;
        }
        case 'empty':
          return (
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.empty, { color: j.soft }]}>
              {copy.adhkar.noMatches}
            </Text>
          );
        case 'favs':
          return <Favourites chapters={item.chapters} ar={ar} onToggle={toggleFavourite} />;
        case 'view':
          return <ArrangementSwitch />;
        case 'shelf':
          return (
            <ShelfHeader
              shelf={item.shelf}
              count={item.chapters.length}
              doneCount={item.chapters.filter((id) => done.has(id)).length}
              expanded={item.expanded}
              rtl={rtl}
              onToggle={toggleShelf}
            />
          );
        case 'row':
          return (
            <ChapterRow
              chapter={item.chapter}
              first={item.first}
              last={item.last}
              shelved={item.shelved}
              note={item.note}
              ar={ar}
              favourite={saved.has(item.chapter.id)}
              done={done.has(item.chapter.id)}
              slots={item.chapter.id === CH_MORNING_EVENING ? slotMarks : undefined}
              onToggle={toggleFavourite}
            />
          );
      }
    },
    [ar, rtl, saved, done, slotMarks, toggleFavourite, toggleShelf, j.soft],
  );
  const renderItem = useCallback(
    ({ item }: { item: Entry }) => <Column style={{ direction: rtl ? 'rtl' : 'ltr' }}>{renderEntry(item)}</Column>,
    [rtl, renderEntry],
  );

  const scrollY = useSharedValue(0);

  return (
    <LargeTitle
      scrollY={scrollY}
      title={copy.adhkar.bookTitle}
      header={<BookHeader ar={ar} />}
      top={<BackOnCover rtl={rtl} />}
      bottomInset={insets.bottom}
      // The list is the page, so it is what keeps a tap under the keyboard.
      keyboardShouldPersistTaps="handled"
      renderList={({ head, scrollProps }) => (
        // One virtualised list for the whole page: the title, search and "for now" card are its
        // header, and rows are made as they come into view.
        <Animated.FlatList
          {...scrollProps}
          data={entries}
          keyExtractor={(e) => e.key}
          renderItem={renderItem}
          ListHeaderComponent={
            <View>
              <Cover />
              <CoverStatusBar scrollY={scrollY} />
              {head}
              <Column style={{ direction: rtl ? 'rtl' : 'ltr' }}>
                {searching ? null : <ForNow />}
                <SearchField value={query} onChange={setQuery} />
              </Column>
            </View>
          }
          initialNumToRender={16}
          maxToRenderPerBatch={24}
          // The copy is read as each cell draws, so a change of interface language redraws them.
          extraData={code}
        />
      )}
    />
  );
});

/** "By moment" or "In order", under the favourites; the Learner's choice is kept. */
function ArrangementSwitch() {
  const arrangement = useAdhkarBook((s) => s.arrangement);
  const set = useAdhkarBook((s) => s.setArrangement);
  useLanguageCode(); // the labels are read as it draws, so a change of interface language redraws it
  const options = [
    { value: 'moment' as const, label: copy.adhkar.viewByMoment },
    { value: 'order' as const, label: copy.adhkar.viewInOrder },
  ];
  return (
    <View testID="adhkar-arrangement" style={styles.arrangement}>
      <SegmentedControl options={options} value={arrangement} onChange={set} label={copy.adhkar.viewLabel} hideLabel />
    </View>
  );
}

const COLLAPSE_Y = 52;
const COVER_RADIUS = 28;
const SHELF_ICON = 44;
const SHELF_STAR = starPath(22, 22, 21);
const SHELF_RADIUS = 20;
const SIGN_ROOM = 200;
/** The gold edge round an open shelf: its header and each of its rows draw their own part of it. */
const EDGE = 1.5;

/**
 * A shelf's sign, name, how many chapters it holds (and how many are done today) and a chevron: one button that opens or closes it.
 * Closed, the chevron points on (the way the text runs); open, it points down. Nothing slides.
 */
const ShelfHeader = memo(function ShelfHeader({
  shelf,
  count,
  doneCount,
  expanded,
  rtl,
  onToggle,
}: {
  shelf: ShelfKey;
  count: number;
  /** How many of its chapters have been read right through today. */
  doneCount: number;
  expanded: boolean;
  rtl: boolean;
  onToggle: (shelf: ShelfKey, expanded: boolean) => void;
}) {
  const j = useJariya();
  const l = useLacquer();
  const name = copy.adhkar.shelf(shelf);
  const chapters = copy.adhkar.chapters(count);
  const doneText = doneCount > 0 ? copy.adhkar.shelfDone(doneCount) : null;
  const { width, fontScale } = useWindowDimensions();
  // The sign is decoration: with very large text on a narrow screen the name needs its room.
  const roomForSign = width / Math.min(fontScale, MAX_FONT_SCALE) >= SIGN_ROOM;
  return (
    <Pressable
      testID={`adhkar-shelf-${shelf}`}
      accessibilityRole="button"
      accessibilityLabel={copy.adhkar.shelfLabel(name, doneText ? copy.adhkar.shelfLabel(chapters, doneText) : chapters)}
      accessibilityState={{ expanded }}
      onPress={() => {
        void haptics.select();
        onToggle(shelf, expanded);
      }}
      style={({ pressed }) => [
        styles.shelf,
        expanded ? [styles.shelfOpen, { borderColor: j.gold }] : { backgroundColor: j.card, borderColor: j.cardBorder },
        pressed && styles.pressed,
      ]}
    >
      {expanded ? <LacquerGround radius={SHELF_RADIUS - EDGE} corners={styles.squareFoot} rules={false} l={l} /> : null}
      {roomForSign ? <View>
      <Svg width={SHELF_ICON} height={SHELF_ICON} viewBox="0 0 44 44" accessible={false} importantForAccessibility="no-hide-descendants">
        <Path d={SHELF_STAR} fill={expanded ? 'none' : j.goldFaint} stroke={expanded ? l.metal : j.gold} strokeWidth={1.1} strokeLinejoin="round" />
        <G transform="translate(12.5 12.5) scale(0.79)">
          <GlyphPaths name={shelf} color={expanded ? l.metalHi : j.goldText} />
        </G>
      </Svg>
      </View> : null}
      <View style={styles.shelfTitles}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.shelfName, { color: expanded ? l.paper : j.ink }]}>
          {name}
        </Text>
        <View style={styles.shelfCounts}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: expanded ? l.soft : j.muted }]}>
            {chapters}
          </Text>
          {doneText ? (
            <Text testID="adhkar-shelf-done" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.shelfDone, { color: expanded ? l.metal : j.goldText }]}>
              {doneText}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={expanded ? { transform: [{ rotate: rtl ? '-90deg' : '90deg' }] } : null}>
        <Icon name={rtl ? 'back' : 'chevron'} mirror={false} color={expanded ? l.paper : j.muted} size={20} />
      </View>
    </Pressable>
  );
});

/** How far the cover carries on above the page, for a pull past the top. */
const OVERSCROLL = 600;
/** From the foot of the page's header up to the middle of the search field, where the cover ends. */
const COVER_FOOT = 32;

/**
 * The cover behind the title and the "for now" card. It scrolls with them and starts above them,
 * under the status bar, so nothing of the page shows over it.
 */
function Cover() {
  const l = useLacquer();
  const insets = useSafeAreaInsets();
  // The page's own space above its header (LargeTitle), and more on web, where a banner may stand.
  const rise = insets.top + 80;
  return (
    <>
      <View pointerEvents="none" style={[styles.above, { top: -rise - OVERSCROLL + 1, backgroundColor: l.glossy ? mix(l.fill[0], '#FFFFFF', GLOSS) : l.ground }]} />
      <View testID="adhkar-cover" pointerEvents="none" style={[styles.cover, { ...StyleSheet.flatten(styles.squareHead), top: -rise, backgroundColor: l.ground }, lacquerShadow(l)]}>
        <LacquerGround radius={COVER_RADIUS} corners={styles.squareHead} pattern rules={false} l={l} />
        <View style={[StyleSheet.absoluteFill, styles.squareHead, styles.coverEdge, { borderColor: l.metal }]} />
      </View>
    </>
  );
}

/**
 * Light status bar text while the cover is under it, the theme's own once the page's bar has covered
 * it. The chapter screen sets its own over this one.
 */
function CoverStatusBar({ scrollY }: { scrollY: SharedValue<number> }) {
  const j = useJariya();
  const [onCover, setOnCover] = useState(true);
  useAnimatedReaction(
    () => scrollY.get() <= COLLAPSE_Y,
    (now, was) => {
      if (was !== null && now !== was) scheduleOnRN(setOnCover, now);
    },
  );
  return <ScreenStatusBar style={onCover || j.dark ? 'light' : 'dark'} />;
}

function BackOnCover({ rtl }: { rtl: boolean }) {
  const l = useLacquer();
  return (
    <Pressable
      testID="adhkar-back"
      accessibilityRole="button"
      accessibilityLabel={copy.adhkar.back}
      onPress={leave}
      style={({ pressed }) => [styles.back, { backgroundColor: withAlpha(l.foot, 0.45), borderColor: withAlpha(l.metal, 0.6) }, pressed && styles.pressed]}
    >
      <Icon name={rtl ? 'chevron' : 'back'} mirror={false} color={l.paper} size={20} />
    </Pressable>
  );
}

/** The title on the cover: the book's name in Arabic, and in English unless the interface is Arabic. */
function BookHeader({ ar }: { ar: boolean }) {
  const l = useLacquer();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={copy.adhkar.bookTitle} style={styles.header}>
      <Text
        accessibilityLanguage="ar"
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.bookAr, { color: l.metal, fontSize: AR_BOOK, lineHeight: bookTitleLine(AR_BOOK) }]}
      >
        {copy.adhkar.bookTitleAr}
      </Text>
      {ar ? null : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.bookEn, { color: l.paper }]}>
          {copy.adhkar.bookTitle}
        </Text>
      )}
    </View>
  );
}

/**
 * The part of the book this hour calls for (or, with nothing to go by, the chapter last opened),
 * one tap away with its medallion. It follows the prayer clock by itself so the list never has to.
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
  const l = useLacquer();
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
      style={({ pressed }) => [styles.forNow, { backgroundColor: withAlpha(l.foot, 0.45), borderColor: withAlpha(l.metal, 0.6) }, pressed && styles.pressed]}
    >
      <Rosette
        testID="adhkar-for-now-rosette"
        size={62}
        total={card.beads.total}
        done={card.beads.done}
        glyph={card.done ? 'check' : KIND_GLYPH[card.kind]}
        rtl={card.rtl}
        l={l}
      />
      <View style={styles.titles}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: l.soft }]}>
          {eyebrow}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.forNowText, { color: l.paper }]}>
          {card.done ? card.line : card.name}
        </Text>
        {card.done ? null : (
          <Text testID="adhkar-for-now-count" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.forNowCount, { color: l.metal }]}>
            {copy.adhkar.progress(card.beads.done, card.beads.total)}
          </Text>
        )}
      </View>
      <Icon name={card.rtl ? 'back' : 'chevron'} mirror={false} color={l.paper} size={20} />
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
/** A page ribbon with a notched end, and its shaded half. */
const RIBBON = 'M0 0H24V38L12 29L0 38Z';
const RIBBON_FOLD = 'M12 0H24V38L12 29Z';

/** The favourites as cards side by side: two to a row on a phone, three on a wide page, one at very large text. */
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
 * One favourite: the chapter's number, its title in the interface's language and its count. The tile
 * opens the chapter; the ribbon hanging from its corner lets it go.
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
  const l = useLacquer();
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
        style={({ pressed }) => [styles.tile, { backgroundColor: j.card, borderColor: j.cardBorder }, pressed && styles.pressed]}
      >
          <Text numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileNumber, { color: j.goldText }]}>
            {String(n)}
          </Text>
          {ar ? (
            <Text
              accessibilityLanguage="ar"
              numberOfLines={2}
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.titleAr, { color: j.ink, fontSize: AR_TITLE, lineHeight: bookTextLine(AR_TITLE) }]}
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
      </Pressable>
      <View pointerEvents="box-none" style={styles.ribbonRow}>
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
        <Svg width={24} height={38} viewBox="0 0 24 38" accessible={false} importantForAccessibility="no-hide-descendants">
          <Path d={RIBBON} fill={l.flap[1]} />
          <Path d={RIBBON_FOLD} fill={l.flap[2]} />
        </Svg>
        <View pointerEvents="none" style={styles.ribbonStar}>
          <FilledStar color={l.onFlap} size={13} />
        </View>
      </Pressable>
      </View>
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
  last,
  shelved,
  note,
  ar,
  favourite,
  done,
  slots,
  onToggle,
}: {
  chapter: HisnChapter;
  first: boolean;
  last: boolean;
  /** On an open shelf: the row continues the gold edge its header begins. */
  shelved: boolean;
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
  const { width, fontScale } = useWindowDimensions();
  const numberW = numberWidth(fontScale);
  // Very large text on a narrow phone: the number goes above the title, so a long word keeps inside the row.
  const stacked = width / Math.min(fontScale, MAX_FONT_SCALE) < SIGN_ROOM;
  const en = chapterTitleEn(chapter);
  const items = copy.adhkar.items(chapter.items.length);
  const morningDone = slots?.[0] === '1';
  const eveningDone = slots?.[1] === '1';
  const label =
    copy.adhkar.chapterRow(n, ar ? chapter.titleAr : en, items) +
    (note ? `. ${note}` : '') +
    (morningDone ? `. ${copy.adhkar.slotDone(copy.adhkar.morning)}` : '') +
    (eveningDone ? `. ${copy.adhkar.slotDone(copy.adhkar.evening)}` : '');
  const arSize = ar ? AR_TITLE_LEAD : AR_TITLE;
  const arabic = (
    <Text
      accessibilityLanguage="ar"
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      style={[styles.titleAr, !ar && styles.titleArBeside, { color: ar ? j.ink : j.soft, fontSize: arSize, lineHeight: bookTextLine(arSize) }]}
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
    <View
      testID={`adhkar-row-all-${chapter.id}`}
      style={[
        styles.cell,
        { backgroundColor: j.card, borderColor: shelved ? j.gold : j.cardBorder },
        shelved ? styles.cellShelved : first && styles.cellFirst,
        last && (shelved ? styles.cellLastShelved : styles.cellLast),
      ]}
    >
      {first ? null : <View testID="adhkar-divider" style={[styles.divider, { backgroundColor: j.glassEdge, marginStart: numberW + space.md }]} />}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={done ? copy.adhkar.rowDone(label) : label}
          onPress={open}
          style={({ pressed }) => [styles.rowButton, stacked && styles.rowButtonStacked, pressed && styles.pressed]}
        >
          {/* A square as wide as the number column, the number in the middle of its star. */}
          <View style={[styles.numberBox, { width: numberW, height: numberW }]}>
            <StarMedallion size={numberW} done={done} />
            <Text testID="adhkar-number" numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.goldText }]}>
              {String(n)}
            </Text>
            {done ? (
              <View testID="adhkar-row-done" style={[styles.doneBadge, { backgroundColor: j.goldText, borderColor: j.card }]}>
                <Icon name="check" color={j.card} size={9} />
              </View>
            ) : null}
          </View>
          <View testID="adhkar-row-titles" style={[styles.titles, stacked && styles.titlesStacked]}>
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
  header: { alignItems: 'center', paddingHorizontal: space.md, paddingBottom: space.sm },
  bookAr: { alignSelf: 'stretch', fontFamily: BOOK_TITLE, textAlign: 'center', writingDirection: 'rtl' },
  bookEn: { fontFamily: typeTokens.display, ...text.subhead, textAlign: 'center' },
  above: { position: 'absolute', left: 0, right: 0, height: OVERSCROLL },
  cover: { position: 'absolute', left: 0, right: 0, bottom: COVER_FOOT },
  squareHead: { borderTopLeftRadius: 0, borderTopRightRadius: 0, borderBottomLeftRadius: COVER_RADIUS, borderBottomRightRadius: COVER_RADIUS },
  coverEdge: { borderBottomWidth: EDGE },
  back: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  find: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 48,
    paddingHorizontal: space.lg,
    borderRadius: 24,
    borderWidth: 1,
    marginTop: space.lg,
    marginBottom: space.sm,
  },
  findInput: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: typeTokens.ui, fontSize: size.subhead },
  findClear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -space.md },
  heading: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.xxl, paddingBottom: space.sm },
  headingText: { fontFamily: typeTokens.uiMedium, ...text.footnote, letterSpacing: 0.4 },
  arrangement: { paddingTop: space.xl, paddingBottom: space.sm },
  shelf: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    marginTop: space.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: SHELF_RADIUS,
    borderWidth: 1,
  },
  shelfOpen: { borderWidth: EDGE, borderBottomWidth: 0, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  squareFoot: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  shelfCounts: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.sm },
  shelfDone: { fontFamily: typeTokens.uiSemiBold, ...text.footnote },
  shelfTitles: { flex: 1, minWidth: 0 },
  shelfName: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.body },
  empty: { fontFamily: typeTokens.ui, ...text.subhead, textAlign: 'center', paddingVertical: space.xxl },
  divider: { height: StyleSheet.hairlineWidth },
  cell: { paddingHorizontal: space.md, borderLeftWidth: 1, borderRightWidth: 1 },
  cellFirst: { borderTopWidth: 1, borderTopLeftRadius: SHELF_RADIUS, borderTopRightRadius: SHELF_RADIUS },
  cellLast: { borderBottomWidth: 1, borderBottomLeftRadius: SHELF_RADIUS, borderBottomRightRadius: SHELF_RADIUS },
  cellShelved: { borderLeftWidth: EDGE, borderRightWidth: EDGE },
  cellLastShelved: { borderBottomWidth: EDGE, borderBottomLeftRadius: SHELF_RADIUS, borderBottomRightRadius: SHELF_RADIUS },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowButton: { flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.md, minHeight: 64 },
  pressed: { opacity: 0.72 },
  rowButtonStacked: { flexDirection: 'column', gap: space.sm },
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
  forNow: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1, borderRadius: 22, paddingHorizontal: space.md, paddingVertical: space.sm },
  forNowText: { alignSelf: 'flex-start', fontFamily: typeTokens.display, ...text.body },
  forNowCount: { alignSelf: 'flex-start', fontFamily: typeTokens.uiSemiBold, ...text.footnote, ...numeric },
  eyebrow: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.caption, letterSpacing: 0.6 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP },
  tile: { flex: 1, minHeight: 116, borderWidth: 1, borderRadius: 18, padding: space.md, gap: space.xs },
  tileNumber: { alignSelf: 'flex-start', fontFamily: typeTokens.display, ...text.subhead, ...numeric },
  // Below the ribbon's row, so a long title never runs under it.
  tileTitle: { alignSelf: 'flex-start', marginTop: space.sm, fontFamily: typeTokens.uiMedium, ...text.subhead },
  tileCount: { alignSelf: 'flex-start', marginTop: 'auto', fontFamily: typeTokens.ui, ...text.footnote },
  // A row across the tile, so the ribbon hangs at the page's far edge in either direction.
  ribbonRow: { position: 'absolute', top: 0, left: 4, right: 4, flexDirection: 'row', justifyContent: 'flex-end' },
  tileStar: { width: 44, height: 44, alignItems: 'center' },
  ribbonStar: { position: 'absolute', top: 9 },
  titles: { flex: 1, minWidth: 0 },
  titlesStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', alignSelf: 'stretch' },
  // Each line sits at the start edge of the page's direction, whatever script it is in.
  titleEn: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.body },
  titleEnQuiet: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote, writingDirection: 'ltr' },
  titleAr: { alignSelf: 'flex-start', fontFamily: BOOK_TEXT, writingDirection: 'rtl' },
  // Under an English name a long title's second line starts where the name does, not at the far edge.
  titleArBeside: { textAlign: 'left' },
  note: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote, writingDirection: 'ltr' },
  noteStart: { writingDirection: 'auto' },
  slots: { alignSelf: 'flex-start', flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.lg, marginTop: space.xs },
  slot: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  slotText: { ...text.footnote },
  count: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -space.sm },
});
