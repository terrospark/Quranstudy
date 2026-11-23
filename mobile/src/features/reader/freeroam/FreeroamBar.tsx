import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useChapters, useVerses } from '../../../api/queries';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { Icon, type IconName } from '../../../ui/icons';
import { shareAyahCard } from '../AyahShareCard';
import { getMushafStyle } from '../mushafStyles';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useBookmark } from '../readerChrome';
import { useReaderSettings } from '../readerSettings';
import { usePlayAction } from '../usePlayAction';
import { translationForDisplay } from '../VerseTile';
import { freeroamStripColour } from './FreeroamHeader';
import { TranslationSheet } from './TranslationSheet';
import { remainingLabel } from './useTimedAutoScroll';

export interface FreeroamAutoScroll {
  running: boolean;
  start: () => void;
  stop: () => void;
  minutesPerJuz: number;
  faster: () => void;
  slower: () => void;
  remainingMs: number;
}

interface Props {
  /** The surah at the top of the screen; Play, Bookmarks and Share are scoped to it. */
  chapter: number;
  visibleVerse: () => number | null;
  page: number;
  /** The ayah the reader last tapped, if any. */
  tappedVerseKey: string | null;
  /** Share of the current juz still ahead, 0 to 1. */
  juzRemaining: number;
  autoScroll: FreeroamAutoScroll;
}

/** "¾" for the juz left, to the nearest quarter (never below ¼). */
export function juzFractionLabel(remaining: number): string {
  const quarters = Math.min(4, Math.max(1, Math.round(remaining * 4)));
  return ['', '¼', '½', '¾', '1'][quarters];
}

const BUTTON_INK = '#FFFFFF';

function BarButton({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} onPress={onPress} style={styles.button}>
      <View style={[styles.disc, active && styles.discActive]}>
        <Icon name={icon} color={BUTTON_INK} size={20} />
      </View>
      <Text numberOfLines={1} style={styles.caption}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Play, Bookmarks, Auto Scroll, Share, Translation and More, with the Auto Scroll countdown above them. */
export const FreeroamBar = memo(function FreeroamBar({ chapter, visibleVerse, page, tappedVerseKey, juzRemaining, autoScroll }: Props) {
  const insets = useSafeAreaInsets();
  const style = getMushafStyle(useReaderSettings((s) => s.mushafStyle));
  const translationId = useReaderSettings((s) => s.translationId);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const { play, playing } = usePlayAction(chapter, visibleVerse);
  const bookmark = useBookmark(chapter, visibleVerse, page);
  const verses = useVerses(chapter, translationId).data;
  const meta = useChapters().data?.find((c) => c.id === chapter);
  const [sheetKey, setSheetKey] = useState<string | null>(null);

  const targetKey = () => tappedVerseKey ?? `${chapter}:${visibleVerse() ?? 1}`;

  const share = () => {
    const verse = verses?.find((v) => v.verseNumber === (visibleVerse() ?? 1)) ?? verses?.[0];
    if (!verse) return;
    const raw = verse.translations?.[0]?.text ?? '';
    void shareAyahCard({
      verseKey: verse.verseKey,
      verseNumber: verse.verseNumber,
      arabicText: verse.textUthmani ?? '',
      englishText: raw ? translationForDisplay(raw) : '',
      surahNameSimple: meta?.nameSimple ?? `Surah ${chapter}`,
      surahNameArabic: meta?.nameArabic,
      juzNumber: verse.juzNumber,
      pageNumber: verse.pageNumber,
      styleId: useReaderSettings.getState().mushafStyle,
    });
  };

  return (
    <View testID="freeroam-bar" style={[styles.wrap, { backgroundColor: freeroamStripColour(style), paddingBottom: insets.bottom + 8 }]}>
      {autoScroll.running && (
        <View style={styles.paceRow}>
          <View testID="freeroam-autoscroll-pill" style={styles.pill}>
            <Text style={styles.pillText}>{copy.freeroamRemaining(juzFractionLabel(juzRemaining), remainingLabel(autoScroll.remainingMs))}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamSlower} onPress={autoScroll.slower} style={styles.step}>
            <Text style={styles.stepText}>−</Text>
          </Pressable>
          <Text style={styles.pillText}>{copy.freeroamPace(autoScroll.minutesPerJuz)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.freeroamFaster} onPress={autoScroll.faster} style={styles.step}>
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
      )}
      <View style={styles.row}>
        <BarButton icon={playing ? 'pause' : 'play'} label={copy.freeroamPlay} active={playing} onPress={() => void play()} />
        <BarButton icon="bookmark" label={copy.freeroamBookmarks} onPress={bookmark} />
        <BarButton icon="sound" label={copy.freeroamAutoScroll} active={autoScroll.running} onPress={() => (autoScroll.running ? autoScroll.stop() : autoScroll.start())} />
        <BarButton icon="share" label={copy.freeroamShare} onPress={share} />
        <BarButton
          icon="language"
          label={copy.freeroamTranslation}
          onPress={() => {
            void haptics.select();
            setSheetKey(targetKey());
          }}
        />
        <BarButton
          icon="more"
          label={copy.readerMore}
          onPress={() => showReaderMenu(readerMenuItems({ showTranslation, setShowTranslation, push: (path) => router.push(path as never) }))}
        />
      </View>
      <TranslationSheet verseKey={sheetKey} onClose={() => setSheetKey(null)} />
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { paddingTop: 8, paddingHorizontal: 8, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  button: { flex: 1, alignItems: 'center', gap: 4, minHeight: 56 },
  disc: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  discActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  caption: { color: BUTTON_INK, fontFamily: 'Inter-Medium', fontSize: 11 },
  paceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  pill: { paddingHorizontal: 12, minHeight: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center' },
  pillText: { color: BUTTON_INK, fontFamily: 'Inter-Medium', fontSize: 12 },
  step: { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  stepText: { color: BUTTON_INK, fontFamily: 'Inter-SemiBold', fontSize: 18 },
});
