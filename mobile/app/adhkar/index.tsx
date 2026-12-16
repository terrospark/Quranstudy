import { useCallback, useMemo, useState } from 'react';
import { router } from '../../src/navigation/router';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../src/copy';
import { EightPointStar, FilledStar } from '../../src/features/adhkar/AdhkarCard';
import { HISN } from '../../src/features/adhkar/hisn.generated';
import { chapterTitleEn } from '../../src/features/adhkar/logic';
import { searchChapters } from '../../src/features/adhkar/search';
import type { HisnChapter } from '../../src/features/adhkar/types';
import { AR, arLine } from '../../src/features/grammar/arabicFace';
import { HeaderIconButton } from '../../src/features/settings/SettingsParts';
import { haptics } from '../../src/haptics';
import { useLanguageCode } from '../../src/i18n/store';
import { isRtl } from '../../src/i18n/language';
import { useAdhkar } from '../../src/state/adhkar';
import { radius, size, space, text } from '../../src/theme/scale';
import { useJariya } from '../../src/theme/theme';
import { MAX_FONT_SCALE, numeric, type as typeTokens } from '../../src/theme/type';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { Icon } from '../../src/ui/icons';
import { LargeTitle } from '../../src/ui/LargeTitle';
import { Column } from '../../src/ui/primitives/Column';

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

type Section = 'fav' | 'all';
type Entry =
  | { kind: 'heading'; key: string; favourites: true }
  | { kind: 'heading'; key: string; favourites: false; count: number }
  | { kind: 'row'; key: string; section: Section; chapter: HisnChapter; first: boolean }
  | { kind: 'empty'; key: string };

/**
 * Ḥiṣn al-Muslim as the contents page of a well-printed book: its name in Arabic under the eight-point
 * star, a search field, the Learner's favourites (in book order) when there are any, then every
 * chapter with its number in the book, its English and Arabic titles and how many adhkar it holds.
 * A row opens the chapter; the star beside it keeps it among the favourites.
 */
export default function AdhkarBook() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const code = useLanguageCode();
  const ar = code === 'ar';
  const rtl = isRtl(code);
  const favourites = useAdhkar((s) => s.favourites);
  const toggleFavourite = useAdhkar((s) => s.toggleFavourite);
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  const entries = useMemo<Entry[]>(() => {
    const found = searchChapters(HISN, query);
    const out: Entry[] = [];
    const saved = new Set(favourites);
    const favChapters = searching ? [] : HISN.filter((c) => saved.has(c.id));
    if (favChapters.length > 0) {
      out.push({ kind: 'heading', key: 'h-fav', favourites: true });
      favChapters.forEach((c, i) => out.push({ kind: 'row', key: `fav-${c.id}`, section: 'fav', chapter: c, first: i === 0 }));
    }
    if (found.length === 0) {
      out.push({ kind: 'empty', key: 'empty' });
      return out;
    }
    out.push({ kind: 'heading', key: 'h-all', favourites: false, count: found.length });
    found.forEach((c, i) => out.push({ kind: 'row', key: `all-${c.id}`, section: 'all', chapter: c, first: i === 0 }));
    return out;
  }, [query, searching, favourites]);

  const saved = useMemo(() => new Set(favourites), [favourites]);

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
      return (
        <ChapterRow
          chapter={item.chapter}
          section={item.section}
          first={item.first}
          ar={ar}
          favourite={saved.has(item.chapter.id)}
          onToggle={toggleFavourite}
        />
      );
    },
    [ar, saved, toggleFavourite, j.soft],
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
}

/** The title page: the star, the book's name in Arabic, and in English unless the interface is Arabic. */
function BookHeader({ ar }: { ar: boolean }) {
  const j = useJariya();
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={copy.adhkar.bookTitle} style={styles.header}>
      <EightPointStar size={26} />
      <Text
        accessibilityLanguage="ar"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.bookAr, { color: j.ink, fontSize: AR_BOOK, lineHeight: arLine(AR_BOOK) }]}
      >
        {copy.adhkar.bookTitleAr}
      </Text>
      {ar ? null : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.bookEn, { color: j.soft }]}>
          {copy.adhkar.bookTitle}
        </Text>
      )}
    </View>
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
      {favourites ? <FilledStar color={j.gold} size={14} /> : null}
      <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.headingText, { color: favourites ? j.goldText : j.muted }]}>
        {title}
      </Text>
    </View>
  );
}

/**
 * One line of the contents: the chapter's number in the book, its titles (Arabic first in the Arabic
 * interface) and its count, then the favourite star as its own button so each reads on its own.
 */
function ChapterRow({
  chapter,
  section,
  first,
  ar,
  favourite,
  onToggle,
}: {
  chapter: HisnChapter;
  section: Section;
  first: boolean;
  ar: boolean;
  favourite: boolean;
  onToggle: (id: number) => void;
}) {
  const j = useJariya();
  const n = BOOK_NUMBER.get(chapter.id) ?? 0;
  const numberW = numberWidth(useWindowDimensions().fontScale);
  const en = chapterTitleEn(chapter);
  const items = copy.adhkar.items(chapter.items.length);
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
  const open = () => {
    void haptics.select();
    router.push({ pathname: '/adhkar/[id]', params: { id: String(chapter.id) } });
  };
  return (
    <View testID={`adhkar-row-${section}-${chapter.id}`}>
      {first ? null : <View testID="adhkar-divider" style={[styles.divider, { backgroundColor: j.glassEdge, marginStart: numberW + space.md }]} />}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.adhkar.chapterRow(n, ar ? chapter.titleAr : en, items)}
          onPress={open}
          style={({ pressed }) => [styles.rowButton, pressed && styles.pressed]}
        >
          {/* Set against the title's edge whichever way the page runs: an end-aligned box, not textAlign. */}
          <View style={[styles.numberBox, { width: numberW }]}>
            <Text testID="adhkar-number" numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, { color: j.goldText }]}>
              {String(n)}
            </Text>
          </View>
          <View style={styles.titles}>
            {ar ? arabic : english}
            {ar ? english : arabic}
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.count, { color: j.muted }]}>
              {items}
            </Text>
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
          {favourite ? <FilledStar color={j.gold} size={20} /> : <Icon name="star" color={j.muted} size={20} />}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.xs, paddingHorizontal: space.xl, paddingTop: space.sm, paddingBottom: space.lg },
  bookAr: { fontFamily: AR, textAlign: 'center', writingDirection: 'rtl' },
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
  numberBox: { alignItems: 'flex-end' },
  number: { fontFamily: typeTokens.display, ...text.body, ...numeric, paddingTop: space.hair },
  titles: { flex: 1, minWidth: 0 },
  // Each line sits at the start edge of the page's direction, whatever script it is in.
  titleEn: { alignSelf: 'flex-start', fontFamily: typeTokens.uiMedium, ...text.body },
  titleEnQuiet: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote, writingDirection: 'ltr' },
  titleAr: { alignSelf: 'flex-start', fontFamily: AR, writingDirection: 'rtl' },
  count: { alignSelf: 'flex-start', fontFamily: typeTokens.ui, ...text.footnote },
  star: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -space.sm },
});
