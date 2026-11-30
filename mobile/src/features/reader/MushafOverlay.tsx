import { router } from 'expo-router';
import { memo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { usePlayback } from '../../state/playback';
import { Icon, type IconName } from '../../ui/icons';
import { mushafEdition } from './mushafEditions';
import { useBookmark } from './readerChrome';
import { usePlayAction } from './usePlayAction';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { getMushafStyle } from './mushafStyles';
import { useReaderSettings } from './readerSettings';
import { type as font } from '../../theme/type';
import { MUSHAF_HIGHLIGHT_COLOURS, useMushafHighlights, type MushafHighlightColour } from './mushafHighlights';
import { useBookmarks } from '../../state/bookmarks';
import { inMvp } from '../mvp';

/** The palette inks, readable on both light and dark Mushaf papers. */
const INK: Record<MushafHighlightColour, string> = {
  gold: '#D4A017',
  emerald: '#10A36B',
  rose: '#E0457B',
  sky: '#1E9BE0',
  violet: '#8B5CF6',
};

const NO_VISIBLE_VERSE = () => null;

/** Which panel is open above the bar: the ⋯ More list, the page jump, or none. */
type Panel = 'more' | 'page' | null;

/**
 * The calm Mushaf controls. Four labelled buttons (Play, Bookmark, Page, More) in one slim bar;
 * everything else lives in the labelled ⋯ More list. The reader hides the whole thing when the
 * page is tapped, and the page never moves when it does.
 */
export const MushafOverlay = memo(function MushafOverlay({
  chapter,
  page,
  onJump,
  visibleVerse = NO_VISIBLE_VERSE,
  onTafsir,
  onVoice,
}: {
  chapter: number;
  page: number;
  onJump: (page: number) => void;
  visibleVerse?: () => number | null;
  onTafsir?: () => void;
  onVoice?: () => void;
}) {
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
  const [panel, setPanel] = useState<Panel>(null);
  // Keep a local draft so digits can be typed cleanly; refresh when swiping changes the page.
  const [draft, setDraft] = useState(String(page));
  const [lastPage, setLastPage] = useState(page);
  if (page !== lastPage) {
    setLastPage(page);
    setDraft(String(page));
  }

  const toggle = (next: Exclude<Panel, null>) => {
    void haptics.tick();
    setPanel((current) => (current === next ? null : next));
  };
  // Run a More-list action, closing the list first so it is gone when the sheet closes.
  const choose = (run: () => void) => () => {
    void haptics.tick();
    setPanel(null);
    run();
  };

  const stop = () => {
    void haptics.tick();
    usePlayer.getState().stop();
  };
  const inputBg = style.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.045)';
  const shadow = style.isDark ? styles.shadowDark : styles.shadowLight;
  const card = { backgroundColor: style.pill, borderColor: style.pillBorder };

  const playbackBadges: string[] = [];
  if (prefs.rate !== 1) playbackBadges.push(`${prefs.rate}×`);
  if (prefs.repeatAyah > 1) playbackBadges.push(`Ayah ${prefs.repeatAyah}×`);
  if (prefs.repeatRange > 1) playbackBadges.push(`Range ${prefs.repeatRange}×`);
  const playbackSub = playbackBadges.length > 0 ? playbackBadges.join(' · ') : undefined;

  const openTafsir = () => {
    if (onTafsir) {
      onTafsir();
      return;
    }
    const { chapter: playingChapter, verseKey } = usePlayer.getState();
    const key = playingChapter === chapter && verseKey ? verseKey : `${chapter}:${visibleVerse() ?? 1}`;
    router.push(`/reader/tafsir?key=${key}` as never);
  };

  const jumpTo = (text: string) => {
    const parsed = Number(text);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= pageCount) onJump(parsed);
    else setDraft(String(page));
  };

  const playLabel = loading ? 'Loading' : playing ? 'Pause' : 'Play';

  return (
    <View testID="mushaf-overlay" style={styles.anchor}>
      {panel === 'more' && (
        <View testID="mushaf-more" accessibilityLabel="More" style={[styles.panel, card, shadow]}>
          <MoreRow icon="tafsir" label="Tafsir" hint="Read the explanation of this ayah" ink={style.ink} muted={style.muted} onPress={choose(openTafsir)} />
          {onVoice && (
            <MoreRow icon="mic" label="Voice commands" hint="Navigate the Quran by speaking" ink={style.ink} muted={style.muted} onPress={choose(onVoice)} />
          )}
          <MoreRow
            icon="layout"
            label="Word-by-word"
            hint="Study each word with its meaning"
            ink={style.ink}
            muted={style.muted}
            onPress={choose(() => useReaderSettings.getState().setLayout('wordByWord'))}
          />
          {inMvp('search') ? (
            <MoreRow icon="search" label="Search" ink={style.ink} muted={style.muted} onPress={choose(() => router.push('/search'))} />
          ) : null}
          <MoreRow icon="palette" label="Mushaf style" hint="Paper colour and script" ink={style.ink} muted={style.muted} onPress={choose(() => router.push('/mushaf-style'))} />
          <MoreRow
            icon="sound"
            label="Reciter"
            hint={reciterName ?? undefined}
            ink={style.ink}
            muted={style.muted}
            onPress={choose(() => router.push('/reader/reciter'))}
          />
          <MoreRow
            icon="more"
            label="Playback options"
            hint={playbackSub ?? 'Speed and repeat'}
            ink={style.ink}
            muted={style.muted}
            onPress={choose(() => router.push('/reader/playback'))}
          />
          <View style={styles.markerBlock}>
            <View style={styles.markerHead}>
              <View style={styles.moreIcon}>
                <View style={[styles.swatch, { backgroundColor: INK[activeColour] }]} />
              </View>
              <View style={styles.moreText}>
                <Text style={[styles.moreLabel, { color: style.ink }]}>Marker colour</Text>
                <Text style={[styles.moreHint, { color: style.muted }]}>Colour that marks the ayah you are on</Text>
              </View>
            </View>
            <View accessibilityRole="radiogroup" accessibilityLabel="Marker colour" style={styles.dots}>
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
                    hitSlop={4}
                    style={[styles.dotRing, active && { borderColor: style.ink }]}
                  >
                    <View style={[styles.dot, { backgroundColor: INK[choice] }]}>{active && <View style={styles.dotCenter} />}</View>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <MoreRow
            icon="sliders"
            label="Reader settings"
            hint="Text size, translation and more"
            ink={style.ink}
            muted={style.muted}
            onPress={choose(() => router.push('/reader/settings'))}
          />
        </View>
      )}

      {panel === 'page' && (
        <View testID="mushaf-page-jump" style={[styles.jumpCard, card, shadow]}>
          <Text style={[styles.jumpLabel, { color: style.ink }]}>Go to page</Text>
          <View style={[styles.pageChip, { backgroundColor: inputBg }]}>
            <TextInput
              testID="mushaf-page-input"
              accessibilityLabel="Page number"
              allowFontScaling={false}
              keyboardType="number-pad"
              maxLength={3}
              value={draft}
              selectTextOnFocus
              autoFocus
              onChangeText={(next) => {
                const value = next.replace(/\D/g, '');
                if (value === '') return;
                setDraft(value);
                const parsed = Number(value);
                if (Number.isInteger(parsed) && parsed >= 1 && parsed <= pageCount) onJump(parsed);
              }}
              onSubmitEditing={() => {
                jumpTo(draft);
                setPanel(null);
              }}
              style={[styles.input, { color: style.ink }]}
            />
            <Text allowFontScaling={false} style={[styles.pageTotal, { color: style.muted }]}>{`of ${pageCount}`}</Text>
          </View>
        </View>
      )}

      {/* The calm bar: four labelled buttons */}
      <View accessibilityRole="toolbar" style={[styles.bar, card, shadow]}>
        {playing && (
          <BarButton label="Stop" ink={style.ink} onPress={stop}>
            <Icon name="stop" color={style.ink} size={22} />
          </BarButton>
        )}
        <BarButton
          label={playLabel}
          ink={style.ink}
          disabled={disabled}
          onPress={() => {
            void haptics.tick();
            play();
          }}
        >
          <View style={[styles.play, { backgroundColor: style.play, opacity: disabled ? 0.5 : 1 }]}>
            <Icon name={playing ? 'pause' : 'play'} color={style.playInk} size={20} />
          </View>
        </BarButton>
        <BarButton label="Bookmark" ink={style.ink} onPress={bookmark}>
          <Icon name="bookmark" color={pageBookmarked ? INK[activeColour] : style.ink} size={24} />
        </BarButton>
        <BarButton
          label={`Page ${page}`}
          a11yLabel="Page number"
          hint="Tap to jump to another page"
          expanded={panel === 'page'}
          ink={panel === 'page' ? INK[activeColour] : style.ink}
          onPress={() => toggle('page')}
        >
          <View style={[styles.pageBadge, { backgroundColor: inputBg }]}>
            <Text allowFontScaling={false} style={[styles.pageBadgeText, { color: style.ink }]}>{page}</Text>
          </View>
        </BarButton>
        <BarButton
          label="More"
          a11yLabel="More"
          hint={inMvp('search') ? 'Tafsir, search, reciter and settings' : 'Tafsir, reciter and settings'}
          expanded={panel === 'more'}
          ink={panel === 'more' ? INK[activeColour] : style.ink}
          onPress={() => toggle('more')}
        >
          <Icon name="more" color={panel === 'more' ? INK[activeColour] : style.ink} size={24} />
        </BarButton>
      </View>
    </View>
  );
});

/** One bar button: the glyph over a short text label, so no button is a guess. */
function BarButton({
  label,
  a11yLabel,
  hint,
  expanded,
  ink,
  disabled,
  onPress,
  children,
}: {
  label: string;
  a11yLabel?: string;
  hint?: string;
  expanded?: boolean;
  ink: string;
  disabled?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11yLabel ?? label}
      accessibilityHint={hint}
      accessibilityState={expanded === undefined ? { disabled: !!disabled } : { expanded, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={styles.barButton}
    >
      <View style={styles.barGlyph}>{children}</View>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={[styles.barLabel, { color: ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A row in the ⋯ More list: icon, a plain-words label and a one-line hint. */
function MoreRow({
  icon,
  label,
  hint,
  ink,
  muted,
  onPress,
}: {
  icon: IconName;
  label: string;
  hint?: string;
  ink: string;
  muted: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      style={({ pressed }) => [styles.moreRow, pressed && styles.pressed]}
    >
      <View style={styles.moreIcon}>
        <Icon name={icon} color={ink} size={20} />
      </View>
      <View style={styles.moreText}>
        <Text style={[styles.moreLabel, { color: ink }]}>{label}</Text>
        {hint ? (
          <Text numberOfLines={1} style={[styles.moreHint, { color: muted }]}>
            {hint}
          </Text>
        ) : null}
      </View>
      <Icon name="chevron" color={muted} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 8, width: '100%', paddingHorizontal: 18 },
  bar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-around',
    width: '100%',
    maxWidth: 420,
    minHeight: 64,
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: 28,
    borderWidth: 1,
  },
  barButton: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minWidth: 56 },
  barGlyph: { height: 36, alignItems: 'center', justifyContent: 'center' },
  barLabel: { fontFamily: font.uiMedium, fontSize: 11.5, textAlign: 'center' },
  play: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  pageBadge: { minWidth: 36, height: 28, paddingHorizontal: 8, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  pageBadgeText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  panel: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 4,
    overflow: 'hidden',
  },
  moreRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 16, paddingVertical: 6 },
  pressed: { opacity: 0.6 },
  moreIcon: { width: 26, alignItems: 'center', justifyContent: 'center' },
  moreText: { flex: 1, gap: 1 },
  moreLabel: { fontFamily: font.uiSemiBold, fontSize: 15 },
  moreHint: { fontFamily: font.ui, fontSize: 12 },
  swatch: { width: 18, height: 18, borderRadius: 9 },
  markerBlock: { paddingHorizontal: 16, paddingVertical: 8, gap: 6 },
  markerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 38 },
  jumpCard: {
    width: '100%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  jumpLabel: { fontFamily: font.uiSemiBold, fontSize: 15 },
  pageChip: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 12, height: 40 },
  input: { fontFamily: font.uiSemiBold, fontSize: 18, minWidth: 36, textAlign: 'center', padding: 0 },
  pageTotal: { fontFamily: font.uiMedium, fontSize: 13 },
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
  dotRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.8,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  dotCenter: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#FFFFFF' },
});
