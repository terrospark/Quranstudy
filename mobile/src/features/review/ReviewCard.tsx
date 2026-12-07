import type { UseQueryResult } from '@tanstack/react-query';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import Animated, { FadeOut } from 'react-native-reanimated';
import { useVerseByKey } from '../../api/hifz';
import { copy } from '../../copy';
import { useChapters, useRecitation } from '../../api/queries';
import type { Verse } from '../../api/types';
import { usePlayer } from '../../audio/player';
import { FADE_MS } from '../../theme/motion';
import { arabicLineHeight } from '../../theme/arabicLine';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { useReaderSettings } from '../reader/readerSettings';
import { useMemorizeReciter } from '../memorize/memorizeReciter';
import { translationForDisplay } from '../reader/VerseTile';
import { quranLtr } from '../../ui/quranDirection';

export const chapterOf = (key: string): number => Number(key.split(':')[0]) || 0;
const verseOf = (key: string): number => Number(key.split(':')[1]) || 0;

interface ReviewCardProps {
  verseKey: string;
  revealed: boolean;
  onReveal: () => void;
}

/**
 * One ayah to recite from memory. Before Reveal only the cover is drawn; on Reveal the
 * text appears at once and the cover fades out over it. The Quran text never animates.
 */
export function ReviewCard({ verseKey, revealed, onReveal }: ReviewCardProps) {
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
      {revealed ? (
        <Revealed verse={verse} url={url} title={title} />
      ) : (
        <Animated.View exiting={FadeOut.duration(FADE_MS)} style={[styles.cover, { backgroundColor: j.surface, borderColor: j.outline }]}>
          <Text style={[styles.prompt, { color: j.ink }]}>{copy.reciteFromMemory}</Text>
          <Text style={[styles.hint, { color: j.soft }]}>{copy.reviewPrompt}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onReveal}
            style={[styles.button, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>{copy.reveal}</Text>
          </Pressable>
        </Animated.View>
      )}
    </Glass>
  );
}

function Revealed({ verse, url, title }: { verse: UseQueryResult<Verse>; url: string | null; title: string }) {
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

  const translation = verse.data.translations[0]?.text;
  return (
    <View style={styles.revealed}>
      <Text
        accessibilityLanguage="ar"
        style={[
          styles.arabic,
          { color: j.ink, fontSize: 30 * fontScale, lineHeight: arabicLineHeight(30 * fontScale) },
        ]}
      >
        {verse.data.textUthmani}
      </Text>
      {translation ? (
        <Text style={[styles.translation, { color: j.soft }]}>{translationForDisplay(translation)}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={copy.playAyah(title)}
        accessibilityState={{ disabled: !url }}
        disabled={!url}
        onPress={() => url && void playWord(url)}
        style={[styles.play, { borderColor: url ? j.accent : j.outline }]}
      >
        <Icon name="play" color={url ? j.accent : j.muted} size={22} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 16 },
  title: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 20 },
  cover: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 20,
  },
  prompt: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 28, textAlign: 'center' },
  hint: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, textAlign: 'center' },
  button: {
    minHeight: 48,
    paddingHorizontal: 28,
    borderRadius: 22,
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  loading: { gap: 12 },
  shortLine: { width: '70%' },
  revealed: { gap: 14 },
  arabic: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'right', ...quranLtr },
  translation: { fontFamily: 'Inter-Regular', fontSize: 16, lineHeight: 24 },
  play: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 20,
    borderRadius: 24,
    borderWidth: 1.5,
    alignSelf: 'flex-start',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
