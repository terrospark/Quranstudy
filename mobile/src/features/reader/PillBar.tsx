import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useShallow } from 'zustand/react/shallow';
import { useRecitation } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { usePlayRange } from '../../state/playRange';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { ProgressLine } from '../../ui/ProgressLine';
import { useReaderSettings } from './readerSettings';
import { useNowPlayingMeta } from './useNowPlayingMeta';

interface Props {
  chapter: number;
  /** The first ayah on screen below the header (else the one the reader opened at), or null. */
  visibleVerse: () => number | null;
}

/** The reader's floating glass pill: layout, play/pause, bookmark and settings. */
export function PillBar({ chapter, visibleVerse }: Props) {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const { data: ayahs, error, refetch } = useRecitation(reciterId, chapter);
  const meta = useNowPlayingMeta(chapter);
  const { mine, playing, loading, index } = usePlayer(
    useShallow((s) => {
      const here = s.chapter === chapter && s.verseKey !== null;
      return {
        mine: here,
        playing: here && s.playing,
        loading: here && s.loading,
        index: here && s.cursor ? s.cursor.index : -1,
      };
    }),
  );
  const total = ayahs?.length ?? 0;

  const play = () => {
    const player = usePlayer.getState();
    if (mine) player.toggle();
    else if (ayahs) {
      // Only the pill uses the sheet's Play choice. "This ayah" and "From this ayah" start at
      // the ayah on screen (or the first, when none is known yet).
      const range = usePlayRange.getState().rangeFor(chapter);
      if (!range) {
        void player.playChapter(chapter, ayahs, undefined, { meta });
        return;
      }
      const verse = range === 'surah' ? null : visibleVerse();
      void player.playChapter(chapter, ayahs, verse ? `${chapter}:${verse}` : undefined, { range, meta });
    }
  };

  const bookmark = () => {
    const { chapter: playingChapter, verseKey } = usePlayer.getState();
    const playingVerse = playingChapter === chapter && verseKey ? Number(verseKey.split(':')[1]) : null;
    const verse = playingVerse ?? visibleVerse();
    useReaderPosition.getState().set(`/reader/${chapter}${verse ? `?verse=${verse}` : ''}`);
    void haptics.tick();
  };

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      {/* Play stays disabled without audio; a failed fetch says why and offers a retry. */}
      {error && !mine && (
        <View style={styles.error}>
          <ErrorCard error={error} onRetry={() => void refetch()} />
        </View>
      )}
      <Glass kind="chrome" strength="bar" radius={30} style={styles.pill}>
        <Item
          icon="layout"
          label={showTranslation ? 'Hide translation' : 'Show translation'}
          color={j.soft}
          onPress={() => setShowTranslation(!showTranslation)}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={loading ? 'Loading' : playing ? 'Pause' : 'Play'}
          accessibilityState={{ disabled: !mine && !ayahs }}
          disabled={!mine && !ayahs}
          onPress={play}
          style={[styles.play, { backgroundColor: j.buttonFill, opacity: !mine && !ayahs ? 0.5 : 1 }]}
        >
          <Icon name={playing ? 'pause' : 'play'} color={j.buttonInk} />
        </Pressable>
        <Item icon="bookmark" label="Bookmark" color={j.soft} onPress={bookmark} />
        <Item icon="settings" label="Reader settings" color={j.soft} onPress={() => router.push('/reader/settings')} />
        {index >= 0 && total > 0 && (
          <View pointerEvents="none" style={styles.progress}>
            <ProgressLine value={(index + 1) / total} />
          </View>
        )}
      </Glass>
    </View>
  );
}

function Item({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.item}>
      <Icon name={icon} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 10 },
  error: { alignSelf: 'stretch' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 },
  item: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  // In the pill's bottom padding, under the buttons, clear of the rounded ends.
  progress: { position: 'absolute', left: 26, right: 26, bottom: 2 },
  play: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
