import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { usePlayback } from '../../state/playback';
import { Icon } from '../../ui/icons';
import { MUSHAF_PAGES } from './PageJump';
import { useBookmark } from './readerChrome';
import { usePlayAction } from './usePlayAction';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { getMushafStyle } from './mushafStyles';
import { useReaderSettings } from './readerSettings';
import { type as font } from '../../theme/type';
import { MUSHAF_HIGHLIGHT_COLOURS, useMushafHighlights, type MushafHighlightColour } from './mushafHighlights';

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
  const { play, playing, loading, disabled } = usePlayAction(chapter, visibleVerse);
  const bookmark = useBookmark(chapter, visibleVerse);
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
  if (page !== lastPage) {
    setLastPage(page);
    setDraft(String(page));
  }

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
          { borderColor: style.pillBorder, backgroundColor: style.pill },
          style.isDark ? styles.shadowDark : styles.shadowLight,
        ]}
      >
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
                active && { borderColor: style.ink },
              ]}
            >
              <View style={[styles.dot, { backgroundColor: INK[choice] }]}>
                {active && <View style={styles.dotCenter} />}
              </View>
            </Pressable>
          );
        })}
        <View style={[styles.rowDivider, { backgroundColor: dividerColor }]} />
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
          style={styles.tool}
        >
          <Icon name="tafsir" color={style.ink} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mushaf style"
          onPress={() => router.push('/mushaf-style')}
          hitSlop={6}
          style={styles.tool}
        >
          <Icon name="palette" color={style.ink} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Bookmark"
          onPress={bookmark}
          hitSlop={6}
          style={styles.tool}
        >
          <Icon name="bookmark" color={style.ink} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search"
          onPress={() => router.push('/search')}
          hitSlop={6}
          style={styles.tool}
        >
          <Icon name="search" color={style.ink} size={16} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Playback options"
          onPress={() => router.push('/reader/playback')}
          hitSlop={6}
          style={styles.tool}
        >
          <Icon name="more" color={style.ink} size={16} />
        </Pressable>
      </View>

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
              if (Number.isInteger(parsed) && parsed >= 1 && parsed <= MUSHAF_PAGES) onJump(parsed);
            }}
            onSubmitEditing={() => {
              const parsed = Number(draft);
              if (Number.isInteger(parsed) && parsed >= 1 && parsed <= MUSHAF_PAGES) onJump(parsed);
              else setDraft(String(page));
            }}
            style={[styles.input, { color: style.ink }]}
          />
          <Text allowFontScaling={false} style={[styles.pageTotal, { color: style.muted }]}>
            /{MUSHAF_PAGES}
          </Text>
        </View>

        {playing && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Stop"
            onPress={stop}
            hitSlop={6}
            style={styles.control}
          >
            <Icon name="stop" color={style.ink} size={15} />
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
          <Icon name={playing ? 'pause' : 'play'} color={style.playInk} size={18} />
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
          <Icon name="sliders" color={style.ink} size={19} />
        </Pressable>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 8, width: '100%', paddingHorizontal: 14 },
  markerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 54,
    width: '100%',
    maxWidth: 460,
    paddingHorizontal: 10,
    borderRadius: 27,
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
    height: 34,
  },
  input: { fontFamily: font.uiSemiBold, fontSize: 14, minWidth: 24, textAlign: 'center', padding: 0 },
  pageTotal: { fontFamily: font.ui, fontSize: 11, marginLeft: 1 },
  control: { width: 30, height: 34, alignItems: 'center', justifyContent: 'center' },
  play: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  reciterWrap: { flex: 1, minHeight: 38, justifyContent: 'center', paddingHorizontal: 2 },
  reciter: { fontFamily: font.uiMedium, fontSize: 14, textAlign: 'center' },
  reciterSub: { fontFamily: font.ui, fontSize: 10.5, textAlign: 'center', marginTop: 1 },
  sliders: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  dotRing: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  dotCenter: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
  rowDivider: { width: 1, height: 16, marginHorizontal: 2 },
  tool: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
});
