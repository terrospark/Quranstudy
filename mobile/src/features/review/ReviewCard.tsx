import type { UseQueryResult } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useVerseByKey } from '../../api/hifz';
import { copy } from '../../copy';
import { useChapters, useRecitation } from '../../api/queries';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { Icon } from '../../ui/icons';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { useReaderSettings } from '../reader/readerSettings';
import { useMemorizeReciter } from '../memorize/memorizeReciter';
import { translationForDisplay } from '../reader/VerseTile';
import { MushafFaceGroup } from '../reader/MushafFace';
import { MushafAyah } from '../teacher/MushafAyah';

export const chapterOf = (key: string): number => Number(key.split(':')[0]) || 0;
/** Largest a word is drawn, whatever the two text sizes add up to: a long word still fits a narrow phone. */
const LARGEST = 56;
const verseOf = (key: string): number => Number(key.split(':')[1]) || 0;

interface ReviewCardProps {
  verseKey: string;
  /** Words uncovered so far with "Stuck?". */
  shown: number;
  revealed: boolean;
}

/**
 * One ayah to recite from memory. Before any help only the cover is drawn. "Stuck?" lays out the whole
 * ayah with its words still covered and uncovers them one by one, so nothing on the page ever moves.
 * The Quran text never animates. The buttons sit at the foot of the session.
 */
export function ReviewCard({ verseKey, shown, revealed }: ReviewCardProps) {
  const j = useJariya();
  const chapter = chapterOf(verseKey);
  const chapters = useChapters();
  const name = chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? copy.surahNumber(chapter);
  const title = copy.reviewAyahTitle(name, verseOf(verseKey));
  // Loaded while hidden, so Reveal shows the ayah at once.
  const verse = useVerseByKey(verseKey);
  const reciterId = useMemorizeReciter((s) => s.id);
  const reciterKind = useMemorizeReciter((s) => s.kind);
  const reciterSource = useMemorizeReciter((s) => s.source);
  const recitation = useRecitation(reciterId, chapter, reciterKind, reciterSource);
  const url = recitation.data?.find((a) => a.verseKey === verseKey)?.url || null;

  return (
    <Glass style={styles.card}>
      <Text style={[styles.title, { color: j.soft }]}>{title}</Text>
      {/* Here from the start, so the wait for the page font is over by the time a word is asked for. */}
      <MushafFaceGroup words={verse.data?.words ?? []} showing={verseKey}>
        {revealed || shown > 0 ? (
          <Passage verse={verse} url={url} title={title} shown={revealed ? undefined : shown} />
        ) : (
          <View style={styles.cover}>
            <Text style={[styles.prompt, { color: j.ink }]}>{copy.reciteFromMemory}</Text>
            <Text style={[styles.hint, { color: j.soft }]}>{copy.reviewPrompt}</Text>
          </View>
        )}
      </MushafFaceGroup>
    </Glass>
  );
}

/** The ayah: `shown` words of it, or all of it with its meaning and its recitation. */
function Passage({ verse, url, title, shown }: { verse: UseQueryResult<Verse>; url: string | null; title: string; shown?: number }) {
  const j = useJariya();
  const fontScale = useReaderSettings((s) => s.fontScale);
  const playWord = usePlayer((s) => s.playWord);

  if (verse.error) return <ErrorCard error={verse.error} message={copy.errorAyah} onRetry={() => void verse.refetch()} />;
  if (!verse.data) {
    return (
      <View accessible accessibilityLabel={copy.grammarLoading} style={styles.loading}>
        <Shimmer width="100%" height={56} radius={10} />
        <View style={styles.shortLine}>
          <Shimmer width="100%" height={18} radius={6} />
        </View>
      </View>
    );
  }

  const size = 30 * fontScale;
  const translation = verse.data.translations[0]?.text;
  return (
    <View style={styles.revealed}>
      <MushafAyah verse={verse.data} size={size} maxScale={Math.min(MAX_FONT_SCALE, Math.max(1, LARGEST / size))} align="start" asOne shown={shown} />
      {shown === undefined ? (
        <>
          {translation ? (
            <Text style={[styles.translation, { color: j.soft }]}>{translationForDisplay(translation)}</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.playAyah(title)}
            accessibilityState={{ disabled: !url }}
            disabled={!url}
            onPress={() => url && void playWord(url)}
            style={[styles.play, { backgroundColor: j.tintFill }]}
          >
            <Icon name="play" color={url ? j.tintInk : j.muted} size={20} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.playText, { color: url ? j.tintInk : j.muted }]}>{copy.listen}</Text>
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexGrow: 1, padding: 20, gap: 16 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 15, lineHeight: 20, textAlign: 'center' },
  cover: { flexGrow: 1, justifyContent: 'center', paddingVertical: 32, paddingHorizontal: 20, alignItems: 'center', gap: 12 },
  prompt: { fontFamily: 'Fraunces-SemiBold', fontSize: 28, lineHeight: 34, textAlign: 'center' },
  hint: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  loading: { gap: 12 },
  shortLine: { width: '70%' },
  revealed: { flexGrow: 1, gap: 16 },
  translation: { fontFamily: 'Inter-Regular', fontSize: 17, lineHeight: 24 },
  play: {
    // At the foot of the page, so the ayah and its meaning stay together at the top.
    marginTop: 'auto',
    minHeight: 52,
    paddingHorizontal: 20,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playText: { fontFamily: 'Inter-SemiBold', fontSize: 17 },
});
