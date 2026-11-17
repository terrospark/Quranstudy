import { router } from 'expo-router';
import { Pressable, ScrollView } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useActiveLearnerId, useMarkDone, useRecitation, useWird } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Icon, type IconName } from '../../ui/icons';
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';
import { sheet } from './sheetStyles';
import { chapterOf } from './useVerse';
import { useUserHighlights } from './userHighlights';

/** What can be done with one ayah: play from it, and mark it done in today's portion. */
export function AyahActions({ verseKey }: { verseKey: string }) {
  const j = useJariya();
  const chapter = chapterOf(verseKey);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const { data: ayahs, error, refetch } = useRecitation(reciterId, chapter);
  const meta = useNowPlayingMeta(chapter);
  const learnerId = useActiveLearnerId();
  const portion = useWird(learnerId).data?.portion;
  const markDone = useMarkDone(learnerId);
  const canMark = !!portion?.keys.includes(verseKey) && !portion.done.includes(verseKey);
  const ayahHighlighted = useUserHighlights((s) => s.ayahs.includes(verseKey));
  const toggleAyah = useUserHighlights((s) => s.toggleAyah);

  const playFromHere = () => {
    if (!ayahs) return;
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
    void haptics.tick();
    router.back();
  };

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>{`Ayah ${verseKey}`}</Text>
      <Item icon="bookmark" label={ayahHighlighted ? copy.removeHighlight : copy.highlightAyah} onPress={toggleHighlight} />
      {ayahs ? <Item icon="play" label="Play from here" onPress={playFromHere} /> : null}
      <Item icon="list" label={copy.wordsAndRoots} onPress={() => router.push(`/reader/ayah-words?key=${verseKey}`)} />
      <Item icon="tafsir" label={copy.tafsir} onPress={() => router.push(`/reader/tafsir?key=${verseKey}`)} />
      {error && !ayahs && <ErrorCard error={error} message={copy.errorAyah} onRetry={() => void refetch()} />}
      {canMark && <Item icon="check" label="Mark done" onPress={mark} />}
    </ScrollView>
  );
}

function Item({ icon, label, onPress, disabled = false }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[sheet.row, { opacity: disabled ? 0.5 : 1 }]}
    >
      <Icon name={icon} color={j.soft} />
      <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
    </Pressable>
  );
}
