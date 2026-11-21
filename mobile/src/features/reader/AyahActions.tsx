import { router } from 'expo-router';
import { Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId, useMarkDone, useRecitation, useWird } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useBookmarks, type AyahMemoStatus } from '../../state/bookmarks';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { sheet } from './sheetStyles';
import { chapterOf, useVerse } from './useVerse';
import { useUserHighlights } from './userHighlights';
import { useMushafHighlights } from './mushafHighlights';
import { translationForDisplay } from './VerseTile';

const MEMO_LABELS: Record<AyahMemoStatus, string> = {
  new: 'Memorize: Start learning',
  learning: 'Memorize: Learning (tap for Memorized)',
  memorized: 'Memorized ✓',
};

/** What can be done with one ayah: play from it, share it, track memorization, and mark it done in today's portion. */
export function AyahActions({ verseKey }: { verseKey: string }) {
  const j = useJariya();
  const chapter = chapterOf(verseKey);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const { data: ayahs, error, refetch } = useRecitation(reciterId, chapter);
  const { verse } = useVerse(verseKey);
  const meta = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const portion = useWird(learnerId).data?.portion;
  const markDone = useMarkDone(learnerId);
  const canMark = !!portion?.keys.includes(verseKey) && !portion.done.includes(verseKey);
  const userAyahHighlighted = useUserHighlights((s) => s.ayahs.includes(verseKey));
  const mushafAyahHighlighted = useMushafHighlights((s) => Boolean(s.ayahs[verseKey]));
  const ayahHighlighted = userAyahHighlighted || mushafAyahHighlighted;
  const toggleAyah = useUserHighlights((s) => s.toggleAyah);
  const toggleMushafAyah = useMushafHighlights((s) => s.toggleAyah);
  const memoStatus = useBookmarks((s) => s.memos[verseKey] ?? 'new');
  const cycleMemo = useBookmarks((s) => s.cycleMemo);

  const playFromHere = () => {
    if (!ayahs) return;
    void haptics.tick();
    router.back();
    void usePlayer.getState().playChapter(chapter, ayahs, verseKey, { meta });
  };
  const mark = () => {
    markDone.mutate(verseKey);
    void haptics.tick();
    router.back();
  };
  const toggleHighlight = () => {
    toggleAyah(verseKey);
    toggleMushafAyah(verseKey);
    void haptics.tick();
    router.back();
  };
  const shareAyah = async () => {
    void haptics.tick();
    const arabic = verse?.textUthmani
      ?? verse?.words?.filter((w) => w.charType !== 'end').map((w) => w.textUthmani).join(' ')
      ?? '';
    const rawTranslation = verse?.translations?.[0]?.text ?? '';
    const english = rawTranslation ? translationForDisplay(rawTranslation) : '';
    const surahTitle = meta.surahName ? `${meta.surahName} (${verseKey})` : `Qur'an ${verseKey}`;
    const lines = [arabic, english ? `“${english}”` : '', `— ${surahTitle}`].filter(Boolean);
    try {
      await Share.share({ message: lines.join('\n\n') });
    } catch {
      // User dismissed share sheet.
    }
  };
  const handleCycleMemo = () => {
    void haptics.tick();
    cycleMemo(verseKey);
  };

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>{`Ayah ${verseKey}`}</Text>
      <Glass style={styles.card}>
        <Item icon="bookmark" label={ayahHighlighted ? copy.removeHighlight : copy.highlightAyah} onPress={toggleHighlight} />
        {ayahs ? <Item icon="play" label="Play from here" onPress={playFromHere} /> : null}
        <Item icon="list" label={copy.wordsAndRoots} chevron onPress={() => router.push(`/reader/ayah-words?key=${verseKey}`)} />
        <Item icon="tafsir" label={copy.tafsir} chevron onPress={() => router.push(`/reader/tafsir?key=${verseKey}`)} />
        <Item icon="target" label={MEMO_LABELS[memoStatus]} onPress={handleCycleMemo} />
        <Item icon="share" label="Share ayah" last={!canMark} onPress={() => void shareAyah()} />
        {canMark && <Item icon="check" label="Mark done" last onPress={mark} />}
      </Glass>
      {error && !ayahs && <ErrorCard error={error} message={copy.errorAyah} onRetry={() => void refetch()} />}
    </ScrollView>
  );
}

function Item({
  icon,
  label,
  onPress,
  disabled = false,
  chevron = false,
  last = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  chevron?: boolean;
  last?: boolean;
}) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        sheet.row,
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge },
        { opacity: disabled ? 0.5 : 1 },
      ]}
    >
      <View style={[styles.iconWrap, { backgroundColor: j.goldFaint }]}>
        <Icon name={icon} color={j.ink} size={18} />
      </View>
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
      {chevron && (
        <Text accessibilityElementsHidden style={{ color: j.muted, fontSize: 20 }}>
          ›
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  row: {
    minHeight: 54,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
