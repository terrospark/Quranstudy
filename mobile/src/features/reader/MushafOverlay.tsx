import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayback } from '../../state/playback';
import { Icon } from '../../ui/icons';
import { juzForEditionPage, mushafEdition } from './mushafEditions';
import { mushafToolbarLayout } from './mushafLayout';
import { useBookmark } from './readerChrome';
import { usePlayAction } from './usePlayAction';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { getMushafStyle } from './mushafStyles';
import { useReaderSettings } from './readerSettings';
import { type as font } from '../../theme/type';
import { MUSHAF_HIGHLIGHT_COLOURS, useMushafHighlights, type MushafHighlightColour } from './mushafHighlights';
import { useBookmarks } from '../../state/bookmarks';

/** The palette inks, readable on both light and dark Mushaf papers. */
const INK: Record<MushafHighlightColour, string> = {
  gold: '#D4A017',
  emerald: '#10A36B',
  rose: '#E0457B',
  sky: '#1E9BE0',
  violet: '#8B5CF6',
};

const NO_VISIBLE_VERSE = () => null;

/**
 * The refined floating Mushaf overlay: quick marker-pen palette + Mushaf paper shortcut tucked
 * above a crisp capsule pill with page jump, recitation transport, reciter title, and settings.
 * Floats cleanly over the full-bleed page and glides away on tap without reflowing a single line.
 */
export const MushafOverlay = memo(function MushafOverlay({
  chapter,
  page,
  onJump,
  visibleVerse = NO_VISIBLE_VERSE,
  onTafsir,
}: {
  chapter: number;
  page: number;
  onJump: (page: number) => void;
  visibleVerse?: () => number | null;
  onTafsir?: () => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const layout = mushafToolbarLayout(screenWidth);
  const stacked = layout === 'stacked';
  const { play, playing, loading, disabled } = usePlayAction(chapter, visibleVerse);
  const script = useReaderSettings((s) => s.script);
  const edition = mushafEdition(script);
  // Saved pages carry Madani numbers, so another print saves the ayah alone.
  const bookmark = useBookmark(chapter, visibleVerse, edition.id === 'madani' ? page : undefined);
  // Pages are numbered by the open print; compare saved (Madani) pages only there.
  const pageCount = edition.pageCount;
  const pageBookmarked = useBookmarks((s) => s.items.some((i) => (edition.id === 'madani' && i.pageNumber === page) || (i.chapter === chapter && !i.pageNumber)));
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const { reciterName } = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const prefs = usePlayback((s) => s.prefsFor(learnerId));
  const colour = useMushafHighlights((s) => s.colour);
  const setColour = useMushafHighlights((s) => s.setColour);
  const recolourChapter = useMushafHighlights((s) => s.recolourChapter);
  const glowColour = useReaderSettings((s) => s.glowColour);
  const setGlowColour = useReaderSettings((s) => s.setGlowColour);
  const activeColour: MushafHighlightColour = glowColour !== 'accent' ? glowColour : colour;
  // Keep a local draft so digits can be typed cleanly; refresh when swiping changes the page.
  const [draft, setDraft] = useState(String(page));
  const [lastPage, setLastPage] = useState(page);
  const [showScrubber, setShowScrubber] = useState(false);
  if (page !== lastPage) {
    setLastPage(page);
    setDraft(String(page));
  }

  const currentJuz = juzForEditionPage(edition, page);
  const stepPage = (delta: number) => {
    const next = Math.max(1, Math.min(pageCount, page + delta));
    if (next === page) return;
    void haptics.tick();
    onJump(next);
  };
  const stepJuz = (delta: number) => {
    const targetJuz = Math.max(1, Math.min(30, currentJuz + delta));
    const startPage = edition.juzStartPages[targetJuz - 1];
    if (!startPage || startPage === page) return;
    void haptics.select();
    onJump(startPage);
  };

  const stop = () => {
    void haptics.tick();
    usePlayer.getState().stop();
  };
  const dividerColor = style.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.12)';
  const inputBg = style.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.045)';

  const playbackBadges: string[] = [];
  if (prefs.rate !== 1) playbackBadges.push(`${prefs.rate}×`);
  if (prefs.repeatAyah > 1) playbackBadges.push(`Ayah ${prefs.repeatAyah}×`);
  if (prefs.repeatRange > 1) playbackBadges.push(`Range ${prefs.repeatRange}×`);
  const playbackSub = playbackBadges.join(' · ');

  return (
    <View testID="mushaf-overlay" style={styles.anchor}>
      {/* Compact marker palette & quick actions floating above the capsule pill */}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Marker colour"
        style={[
          styles.markerRow,
          layout === 'compact' && styles.markerRowCompact,
          stacked && styles.markerRowStacked,
          { borderColor: style.pillBorder, backgroundColor: style.pill },
          style.isDark ? styles.shadowDark : styles.shadowLight,
        ]}
      >
        <View style={[styles.markerGroup, layout === 'compact' && styles.markerGroupCompact]}>
        {MUSHAF_HIGHLIGHT_COLOURS.map((choice) => {
          const active = activeColour === choice;
          return (
            <Pressable
              key={choice}
              testID={`mushaf-glow-${choice}`}
              accessibilityRole="radio"
              accessibilityLabel={choice}
              accessibilityState={{ selected: active }}
              onPress={() => {
                void haptics.tick();
                setColour(choice);
                setGlowColour(choice);
                recolourChapter(chapter, choice);
              }}
              hitSlop={5}
              style={[
                styles.dotRing,
                layout === 'compact' && styles.dotRingCompact,
                active && { borderColor: style.ink },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: INK[choice] }]}>
                {active && <View style={styles.dotCenter} />}
              </View>
            </Pressable>
          );
        })}
        </View>
        {!stacked && <View style={[styles.rowDivider, { backgroundColor: dividerColor }]} />}
        <View style={[styles.markerGroup, layout === 'compact' && styles.markerGroupCompact]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerTafsir}
          onPress={() => {
            void haptics.tick();
            if (onTafsir) {
              onTafsir();
              return;
            }
            const { chapter: playingChapter, verseKey } = usePlayer.getState();
            const key = playingChapter === chapter && verseKey ? verseKey : `${chapter}:${visibleVerse() ?? 1}`;
            router.push(`/reader/tafsir?key=${key}` as never);
          }}
          hitSlop={6}
          style={layout === 'compact' ? [styles.tool, styles.toolCompact] : styles.tool}
        >
          <Icon name="tafsir" color={style.ink} size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mushaf style"
          onPress={() => router.push('/mushaf-style')}
          hitSlop={6}
          style={layout === 'compact' ? [styles.tool, styles.toolCompact] : styles.tool}
        >
          <Icon name="palette" color={style.ink} size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bookmark"
          onPress={bookmark}
          hitSlop={6}
          style={layout === 'compact' ? [styles.tool, styles.toolCompact] : styles.tool}
        >
          <Icon name="bookmark" color={pageBookmarked ? INK[activeColour] : style.ink} size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search"
          onPress={() => router.push('/search')}
          hitSlop={6}
          style={layout === 'compact' ? [styles.tool, styles.toolCompact] : styles.tool}
        >
          <Icon name="search" color={style.ink} size={18} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Playback options"
          onPress={() => router.push('/reader/playback')}
          hitSlop={6}
          style={layout === 'compact' ? [styles.tool, styles.toolCompact] : styles.tool}
        >
          <Icon name="more" color={style.ink} size={18} />
        </Pressable>
        <View style={[styles.rowDivider, { backgroundColor: dividerColor }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch to Word-by-Word"
          onPress={() => {
            void haptics.select();
            useReaderSettings.getState().setLayout('wordByWord');
          }}
          hitSlop={6}
          style={[styles.studyChip, layout === 'compact' && styles.studyChipCompact, { backgroundColor: inputBg }]}
        >
          <Text allowFontScaling={false} style={[styles.studyChipText, { color: style.ink }]}>
            Study
          </Text>
        </Pressable>
        </View>
      </View>

      {/* Expandable RTL Page & Juz Quick Scrubber Bar */}
      {showScrubber && (
        <View
          testID="mushaf-page-scrubber"
          style={[
            styles.scrubberCard,
            { backgroundColor: style.pill, borderColor: style.pillBorder },
            style.isDark ? styles.shadowDark : styles.shadowLight,
          ]}
        >
          <View style={styles.scrubberHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous juz"
              disabled={currentJuz <= 1}
              onPress={() => stepJuz(-1)}
              style={[styles.scrubPill, { backgroundColor: inputBg, opacity: currentJuz <= 1 ? 0.4 : 1 }]}
            >
              <Text allowFontScaling={false} style={[styles.scrubPillText, { color: style.ink }]}>− Juz</Text>
            </Pressable>
            <Text allowFontScaling={false} style={[styles.scrubberTitle, { color: style.ink }]}>
              {`Juz' ${currentJuz} · Page ${page} of ${pageCount}`}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next juz"
              disabled={currentJuz >= 30}
              onPress={() => stepJuz(1)}
              style={[styles.scrubPill, { backgroundColor: inputBg, opacity: currentJuz >= 30 ? 0.4 : 1 }]}
            >
              <Text allowFontScaling={false} style={[styles.scrubPillText, { color: style.ink }]}>+ Juz</Text>
            </Pressable>
          </View>
          <View style={[styles.scrubTrack, { backgroundColor: inputBg }]}>
            <View
              style={[
                styles.scrubFill,
                {
                  backgroundColor: INK[activeColour],
                  width: `${Math.max(1.5, Math.min(100, (page / pageCount) * 100))}%`,
                },
              ]}
            />
          </View>
          <View style={styles.scrubberSteps}>
            {[
              { label: '−20', delta: -20 },
              { label: '−5', delta: -5 },
              { label: '−1', delta: -1 },
              { label: '+1', delta: 1 },
              { label: '+5', delta: 5 },
              { label: '+20', delta: 20 },
            ].map((s) => (
              <Pressable
                key={s.label}
                accessibilityRole="button"
                accessibilityLabel={s.delta === -1 ? 'Previous page' : s.delta === 1 ? 'Next page' : `Step page ${s.label}`}
                onPress={() => stepPage(s.delta)}
                style={[styles.stepChip, { backgroundColor: inputBg }]}
              >
                <Text allowFontScaling={false} style={[styles.stepChipText, { color: style.ink }]}>
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Main floating audio & navigation capsule */}
      <View
        style={[
          styles.pill,
          { backgroundColor: style.pill, borderColor: style.pillBorder },
          style.isDark ? styles.shadowDark : styles.shadowLight,
        ]}
      >
        <View style={[styles.pageChip, { backgroundColor: inputBg }]}>
          <TextInput
            testID="mushaf-page-input"
            accessibilityLabel="Page number"
            allowFontScaling={false}
            keyboardType="number-pad"
            maxLength={3}
            value={draft}
            selectTextOnFocus
            onChangeText={(next) => {
              const value = next.replace(/\D/g, '');
              if (value === '') return;
              setDraft(value);
              const parsed = Number(value);
              if (Number.isInteger(parsed) && parsed >= 1 && parsed <= pageCount) onJump(parsed);
            }}
            onSubmitEditing={() => {
              const parsed = Number(draft);
              if (Number.isInteger(parsed) && parsed >= 1 && parsed <= pageCount) onJump(parsed);
              else setDraft(String(page));
            }}
            style={[styles.input, { color: style.ink }]}
          />
          <Pressable
            testID="mushaf-scrubber-toggle"
            accessibilityRole="button"
            accessibilityLabel="Page scrubber"
            accessibilityState={{ expanded: showScrubber }}
            onPress={() => {
              void haptics.tick();
              setShowScrubber((v) => !v);
            }}
            hitSlop={6}
            style={styles.pageTotalBtn}
          >
            <Text allowFontScaling={false} style={[styles.pageTotal, { color: showScrubber ? INK[activeColour] : style.muted }]}>
              /{pageCount} ▾
            </Text>
          </Pressable>
        </View>

        {playing && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop"
            onPress={stop}
            hitSlop={6}
            style={styles.control}
          >
            <Icon name="stop" color={style.ink} size={17} />
          </Pressable>
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={loading ? 'Loading' : playing ? 'Pause' : 'Play'}
          disabled={disabled}
          onPress={() => {
            void haptics.tick();
            play();
          }}
          hitSlop={6}
          style={[styles.play, { backgroundColor: style.play, opacity: disabled ? 0.5 : 1 }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={style.playInk} size={20} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={reciterName ?? 'Recitation'}
          onPress={() => router.push('/reader/playback')}
          style={styles.reciterWrap}
        >
          <Text numberOfLines={1} style={[styles.reciter, { color: style.ink }]}>
            {reciterName ?? 'Mishari with Ibrahim Walk'}
          </Text>
          {playbackSub !== '' && (
            <Text numberOfLines={1} style={[styles.reciterSub, { color: style.muted }]}>
              {playbackSub}
            </Text>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reader settings"
          onPress={() => router.push('/reader/settings')}
          hitSlop={8}
          style={styles.sliders}
        >
          <Icon name="sliders" color={style.ink} size={21} />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 8, width: '100%', paddingHorizontal: 18 },
  markerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    maxWidth: '100%',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  markerRowCompact: { gap: 3, paddingHorizontal: 7 },
  markerRowStacked: {
    flexDirection: 'column',
    gap: 4,
    paddingVertical: 6,
    borderRadius: 22,
  },
  markerGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  markerGroupCompact: { gap: 3 },
  dotRingCompact: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5 },
  toolCompact: { width: 25, height: 28 },
  studyChipCompact: { paddingHorizontal: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 52,
    width: '100%',
    maxWidth: 420,
    paddingHorizontal: 10,
    borderRadius: 26,
    borderWidth: 1,
  },
  shadowLight: {
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 5 },
    elevation: 5,
  },
  shadowDark: {
    shadowColor: '#000',
    shadowOpacity: 0.42,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pageChip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 8,
    height: 33,
  },
  pageTotalBtn: {
    height: 30,
    justifyContent: 'center',
    paddingLeft: 1,
  },
  scrubberCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  scrubberHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scrubberTitle: {
    fontFamily: font.uiSemiBold,
    fontSize: 12,
    textAlign: 'center',
    flex: 1,
  },
  scrubPill: {
    paddingHorizontal: 10,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrubPillText: {
    fontFamily: font.uiSemiBold,
    fontSize: 11,
  },
  scrubTrack: {
    height: 5,
    borderRadius: 3,
    overflow: 'hidden',
    flexDirection: 'row-reverse',
  },
  scrubFill: {
    height: '100%',
    borderRadius: 3,
  },
  scrubberSteps: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  stepChip: {
    flex: 1,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepChipText: {
    fontFamily: font.uiSemiBold,
    fontSize: 11.5,
  },
  input: { fontFamily: font.uiSemiBold, fontSize: 14, minWidth: 24, textAlign: 'center', padding: 0 },
  pageTotal: { fontFamily: font.uiMedium, fontSize: 11.5 },
  control: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
  play: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  studyChip: {
    height: 26,
    paddingHorizontal: 9,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  studyChipText: { fontFamily: 'Inter-SemiBold', fontSize: 11.5 },
  reciterWrap: { flex: 1, minHeight: 38, justifyContent: 'center', paddingHorizontal: 2 },
  reciter: { fontFamily: font.uiMedium, fontSize: 14, textAlign: 'center' },
  reciterSub: { fontFamily: font.ui, fontSize: 10.5, textAlign: 'center', marginTop: 1 },
  sliders: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  dotRing: {
    width: 25,
    height: 25,
    borderRadius: 12.5,
    borderWidth: 1.8,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 17, height: 17, borderRadius: 8.5, alignItems: 'center', justifyContent: 'center' },
  dotCenter: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
  rowDivider: { width: 1, height: 17, marginHorizontal: 2 },
  tool: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
});
