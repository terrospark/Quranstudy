import { Fragment, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import { router } from '../../navigation/router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { radius, size as fontSize, space, text } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { OrnamentDivider } from '../../ui/OrnamentDivider';
import { AR, arLine } from '../grammar/arabicFace';
import { BeadCounter } from './BeadCounter';
import { BasmalaPart, QuranPart } from './QuranPart';
import { onlySlot, stepsFor } from './logic';
import { ARABIC_SIZES, DEFAULT_TEXT_SIZE, textScale, type DhikrTextSize } from './textSize';
import { CREST_RISE, LeafCorners, LeafCrest } from './ornament';
import { alignFor, isShortPart, isShortSource, splitNote } from './readingLayout';
import type { AdhkarSlot, HisnItem, HisnPart, HisnSourceRef } from './types';

/** The du'a's Arabic on the page: the book's own text, in the lesson face, never the Mushaf's. */

interface Props {
  item: HisnItem;
  slot: AdhkarSlot | null;
  taps: number;
  onTap(): void;
  /** Takes one count back (the counter's long press); omitted, the counter has no such action. */
  onUntap?(): void;
  showTranslit: boolean;
  /** The English meaning: hidden in the Arabic interface, which reads the Arabic alone. */
  showMeaning: boolean;
  /** How large the words are (the Learner's choice); the page's usual size when omitted. */
  textSize?: DhikrTextSize;
  /** Turn to the previous or next dhikr; null at the chapter's ends. */
  onPrevious?: (() => void) | null;
  onNext?: (() => void) | null;
  /** Set under the text, at the foot of the page (the page's own settings). */
  footer?: ReactNode;
  /** Docked above the counter, outside the scroll, so it stays put while the text moves (the audio bar). */
  dock?: ReactNode;
  /** Set on the leaf itself, so it can be photographed to share. */
  leafRef?: RefObject<ComponentRef<typeof View> | null>;
  /** While the leaf is photographed it carries the book and app name at its foot; never otherwise. */
  capturing?: boolean;
}

/**
 * One dhikr as a page of a printed book: its parts in the book's order on a paper leaf that
 * scrolls when the text is long, and under it, outside the scroll, the bead counter between the
 * page-turn buttons, so counting never fights with reading.
 */
export function DhikrPage({ item, slot, taps, onTap, onUntap, showTranslit, showMeaning, textSize = DEFAULT_TEXT_SIZE, onPrevious, onNext, footer, dock, leafRef, capturing = false }: Props) {
  const j = useJariya();
  const only = onlySlot(item, slot);
  return (
    <View style={styles.root}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} testID={`dhikr-page-${item.id}`}>
        <View ref={leafRef} collapsable={false} style={[styles.leaf, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
          <LeafCrest />
          <LeafCorners />
          {only ? (
            <Text
              testID="dhikr-only-slot"
              accessibilityRole="text"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.onlySlot, { color: j.muted }]}
            >
              {only === 'morning' ? copy.adhkar.onlyMorning : copy.adhkar.onlyEvening}
            </Text>
          ) : null}
          {item.parts.map((part, i) => {
            const prev = item.parts[i - 1];
            // A basmala heads the surah it opens, inside that surah's frame (drawn there, not here).
            if (part.kind === 'basmala' && item.parts[i + 1]?.kind === 'quran') return null;
            return (
              <Fragment key={i}>
                <Part part={part} basmala={prev?.kind === 'basmala'} showTranslit={showTranslit} showMeaning={showMeaning} size={textSize} />
              </Fragment>
            );
          })}
          {item.source && <SourceNote key={item.id} source={item.source} />}
          {capturing ? (
            <Text testID="dhikr-share-footer" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.shareFooter, { color: j.muted }]}>
              {copy.adhkar.shareFooter}
            </Text>
          ) : null}
        </View>
        {footer}
      </ScrollView>
      {dock}
      <View style={[styles.counterRow, { borderTopColor: j.glassEdge }]}>
        <TurnButton toward="previous" label={copy.adhkar.previous} onPress={onPrevious ?? null} />
        <BeadCounter steps={stepsFor(item, slot)} taps={taps} onTap={onTap} onUntap={onUntap} />
        <TurnButton toward="next" label={copy.adhkar.next} onPress={onNext ?? null} />
      </View>
    </View>
  );
}

function Part({ part, basmala, showTranslit, showMeaning, size }: { part: HisnPart; basmala: boolean; showTranslit: boolean; showMeaning: boolean; size: DhikrTextSize }) {
  switch (part.kind) {
    case 'quran':
      return <QuranPart part={part} basmala={basmala} showTranslit={showTranslit} showMeaning={showMeaning} scale={textScale(size)} />;
    case 'basmala':
      return <BasmalaPart scale={textScale(size)} />;
    case 'read':
      return <ReadPart surahs={part.surahs} />;
    default:
      return <TextPart ar={part.ar} en={part.en} translit={part.translit} showTranslit={showTranslit} showMeaning={showMeaning} size={size} />;
  }
}

/**
 * The book's Arabic, then under a thin rule its transliteration and English meaning. A line the book
 * leaves empty is not drawn at all: the ta'awwudh before Ayat al-Kursi has no meaning of its own
 * here, and the English note before the three surahs (25:5) has no Arabic of its own.
 */
function TextPart({ ar, en, translit, showTranslit, showMeaning, size }: { ar: string; en: string; translit: string | null; showTranslit: boolean; showMeaning: boolean; size: DhikrTextSize }) {
  const j = useJariya();
  const rtl = isRtl(useLanguageCode());
  const sound = showTranslit ? (translit ?? '').trim() : '';
  const meaning = showMeaning ? en.trim() : '';
  const arabic = ar.trim();
  if (!arabic && !sound && !meaning) return null;
  const scale = textScale(size);
  const arSize = ARABIC_SIZES[size];
  const short = isShortPart({ ar: arabic, meaning, translit: sound }, scale);
  const sounded = splitNote(sound);
  const meant = splitNote(meaning);
  return (
    <View testID="dhikr-text-part" style={styles.part}>
      {arabic ? (
        <Text
          testID="dhikr-arabic"
          accessibilityLanguage="ar"
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.arabic, alignFor('arabic', short, rtl), { color: j.ink, fontSize: arSize, lineHeight: arLine(arSize) }]}
        >
          {arabic}
        </Text>
      ) : null}
      {arabic && (sound || meaning) ? <OrnamentDivider size={10} /> : null}
      {sound ? (
        <>
          <Text testID="dhikr-translit" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.translit, alignFor('latin', short, rtl), { color: j.muted, fontSize: fontSize.subhead * scale, lineHeight: 23 * scale }]}>
            {sounded.main}
          </Text>
          {sounded.note ? (
            <Text testID="dhikr-translit-note" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.aside, styles.translitAside, alignFor('latin', short, rtl), { color: j.muted, fontSize: fontSize.footnote * scale, lineHeight: 19 * scale }]}>
              {sounded.note}
            </Text>
          ) : null}
        </>
      ) : null}
      {meaning ? (
        <>
          <Text testID="dhikr-meaning" accessibilityLanguage="en" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.meaning, alignFor('latin', short, rtl), { color: j.soft, fontSize: 18 * scale, lineHeight: 27 * scale }]}>
            {meant.main}
          </Text>
          {meant.note ? (
            <Text testID="dhikr-meaning-note" accessibilityLanguage="en" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.aside, alignFor('latin', short, rtl), { color: j.muted, fontSize: fontSize.footnote * scale, lineHeight: 19 * scale }]}>
              {meant.note}
            </Text>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** "Read As-Sajdah": the book asks for whole surahs, which the reader opens. */
function ReadPart({ surahs }: { surahs: number[] }) {
  const j = useJariya();
  const chapters = useChapters().data;
  return (
    <View style={styles.read}>
      {surahs.map((n) => {
        const name = chapters?.find((c) => c.id === n)?.nameSimple ?? copy.surahNumber(n);
        const label = copy.adhkar.read(name);
        return (
          <Pressable
            key={n}
            accessibilityRole="link"
            accessibilityLabel={label}
            onPress={() => {
              void haptics.select();
              router.push(`/reader/${n}`);
            }}
            style={({ pressed }) => [styles.readButton, { backgroundColor: j.tintFill }, pressed && styles.pressed]}
          >
            <Icon name="book" color={j.tintInk} size={18} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.readText, { color: j.tintInk }]}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * Previous sits at the start edge and next at the end edge of the page's direction, which the
 * screen sets from the interface language; the arrows follow the same language (not the native
 * layout direction, which flips only after a restart), as the Today card's chevron does.
 */
function TurnButton({ toward, label, onPress }: { toward: 'previous' | 'next'; label: string; onPress: (() => void) | null }) {
  const j = useJariya();
  const rtl = isRtl(useLanguageCode());
  const icon = (toward === 'next') === rtl ? 'back' : 'chevron';
  const disabled = !onPress;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        void haptics.select();
        onPress?.();
      }}
      style={({ pressed }) => [styles.turn, { borderColor: j.cardBorder, opacity: disabled ? 0.3 : 1 }, pressed && styles.pressed]}
    >
      <Icon name={icon} mirror={false} color={j.ink} size={22} />
    </Pressable>
  );
}

/** Longer than this, a reference folds to a few lines: some carry the book's whole footnote. */
const FOLD_AT = 160;
const FOLDED_LINES = 3;

/**
 * Where the book took the dhikr from, at the foot of the leaf like a printed footnote: the Arabic
 * book's reference in the Arabic interface, the English edition's otherwise (ADR 0025).
 */
export function SourceNote({ source }: { source: HisnSourceRef }) {
  const j = useJariya();
  const code = useLanguageCode();
  const arabic = code === 'ar';
  const rtl = isRtl(code);
  const [open, setOpen] = useState(false);
  const note = (arabic ? source.ar ?? source.en : source.en ?? source.ar) ?? '';
  if (!note) return null;
  const noteIsArabic = note === source.ar;
  const long = note.length > FOLD_AT;
  const short = isShortSource(note);
  return (
    <View testID="dhikr-source" style={[styles.source, short && styles.sourceShort, { borderTopColor: j.cardBorder }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sourceLabel, alignFor(noteIsArabic ? 'arabic' : 'latin', short, rtl), { color: j.muted }]}>
        {copy.adhkar.source}
      </Text>
      <Text
        testID="dhikr-source-text"
        accessibilityLanguage={noteIsArabic ? 'ar' : 'en'}
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        numberOfLines={long && !open ? FOLDED_LINES : undefined}
        style={[styles.sourceText, noteIsArabic && styles.sourceArabic, alignFor(noteIsArabic ? 'arabic' : 'latin', short, rtl), { color: j.muted }]}
      >
        {note}
      </Text>
      {long && (
        <Pressable
          testID="dhikr-source-toggle"
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          hitSlop={12}
          onPress={() => {
            void haptics.select();
            setOpen((o) => !o);
          }}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.sourceToggle, { color: j.tintInk }]}>
            {open ? copy.adhkar.sourceLess : copy.adhkar.sourceMore}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  // The top padding leaves room for the crest that stands above the leaf.
  scrollContent: { paddingHorizontal: space.lg, paddingTop: CREST_RISE + space.xs, paddingBottom: space.xl, gap: space.lg },
  leaf: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.card, paddingHorizontal: space.xl, paddingVertical: space.xxl, gap: space.xxl },
  // Sits above the first part, in the leaf's flow (its gap spaces it from the text).
  onlySlot: { fontFamily: typeTokens.uiMedium, ...text.caption, textAlign: 'center', textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: -space.md },
  shareFooter: { fontFamily: typeTokens.uiMedium, ...text.caption, textAlign: 'center', letterSpacing: 0.6 },
  part: { gap: space.md },
  // Alignment comes from `alignFor`: centred when short, else by the text's language.
  arabic: { fontFamily: AR },
  translit: { fontFamily: typeTokens.ui, fontStyle: 'italic', fontSize: fontSize.subhead, lineHeight: 23 },
  meaning: { fontFamily: typeTokens.reading, fontSize: 18, lineHeight: 27 },
  // The bracketed aside under a meaning or transliteration: smaller, and muted.
  aside: { fontFamily: typeTokens.ui, fontSize: fontSize.footnote, lineHeight: 19 },
  translitAside: { fontStyle: 'italic' },
  read: { gap: space.sm, alignItems: 'center' },
  readButton: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.pill },
  readText: { fontFamily: typeTokens.uiMedium, ...text.body },
  counterRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  turn: { width: 48, height: 48, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
  source: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.md, gap: space.xs },
  sourceShort: { alignItems: 'center' },
  sourceLabel: { fontFamily: typeTokens.uiMedium, ...text.caption, textTransform: 'uppercase', letterSpacing: 0.6 },
  sourceText: { fontFamily: typeTokens.ui, ...text.footnote },
  sourceArabic: { fontFamily: AR, fontSize: 15, lineHeight: 26 },
  sourceToggle: { fontFamily: typeTokens.uiMedium, ...text.footnote },
});
