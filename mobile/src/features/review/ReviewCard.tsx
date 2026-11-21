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
import { useJariya } from '../../theme/theme';
import { type } from '../../theme/type';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Shimmer } from '../../ui/Shimmer';
import { useReaderSettings } from '../reader/readerSettings';
import { translationForDisplay } from '../reader/VerseTile';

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
  const name = chapters.data?.find((c) => c.id === chapter)?.nameSimple ?? `Surah ${chapter}`;
  // Loaded while hidden, so Reveal shows the ayah at once.
  const verse = useVerseByKey(verseKey);
  const reciterId = useReaderSettings((s) => s.reciterId);
  const recitation = useRecitation(reciterId, chapter);
  const url = recitation.data?.find((a) => a.verseKey === verseKey)?.url || null;

  return (
    <View style={[styles.card, { backgroundColor: j.page, borderColor: j.hairline }]}>
      <Text style={[styles.title, { color: j.soft }]}>{`${name} · Ayah ${verseOf(verseKey)}`}</Text>
      {revealed ? (
        <Revealed verse={verse} url={url} />
      ) : (
        <Animated.View exiting={FadeOut.duration(FADE_MS)} style={[styles.cover, { backgroundColor: j.bg, borderColor: j.hairline }]}>
          <Text style={[styles.prompt, { color: j.ink }]}>Recite from memory</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onReveal}
            style={[styles.button, { backgroundColor: j.buttonFill }]}
          >
            <Text style={[styles.buttonText, { color: j.buttonInk }]}>Reveal</Text>
          </Pressable>
        </Animated.View>
      )}
    </View>
  );
}

function Revealed({ verse, url }: { verse: UseQueryResult<Verse>; url: string | null }) {
  const j = useJariya();
  const fontScale = useReaderSettings((s) => s.fontScale);
  const playWord = usePlayer((s) => s.playWord);

  if (verse.error) return <ErrorCard error={verse.error} message={copy.errorAyah} onRetry={() => void verse.refetch()} />;
  if (!verse.data) {
    return (
      <View accessible accessibilityLabel="Loading" accessibilityRole="progressbar" style={styles.loading}>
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
          { color: j.ink, fontSize: 30 * fontScale, lineHeight: 30 * fontScale * 2.1 },
        ]}
      >
        {verse.data.textUthmani}
      </Text>
      {translation ? (
        <Text style={[styles.translation, { color: j.soft }]}>{translationForDisplay(translation)}</Text>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !url }}
        disabled={!url}
        onPress={() => url && void playWord(url)}
        style={[styles.play, { borderColor: url ? j.accent : j.outline }]}
      >
        <Text style={[styles.playText, { color: url ? j.accent : j.muted }]}>Play</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 16, borderRadius: 16, borderWidth: 1 },
  title: { fontFamily: type.uiMedium, fontSize: 15, lineHeight: 20 },
  cover: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 32,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 20,
  },
  prompt: { fontFamily: type.display, fontSize: 22, lineHeight: 28, textAlign: 'center' },
  button: {
    minHeight: 44,
    paddingHorizontal: 28,
    borderRadius: 22,
    justifyContent: 'center',
  },
  buttonText: { fontFamily: type.uiSemiBold, fontSize: 16 },
  loading: { gap: 12 },
  shortLine: { width: '70%' },
  revealed: { gap: 14 },
  arabic: { fontFamily: 'AmiriQuran', writingDirection: 'rtl', textAlign: 'right' },
  translation: { fontFamily: type.reading, fontSize: 16, lineHeight: 24 },
  play: {
    minHeight: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    borderWidth: 1.5,
    alignSelf: 'flex-start',
    justifyContent: 'center',
  },
  playText: { fontFamily: type.uiSemiBold, fontSize: 15 },
});
