import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { ProgressLine } from '../../ui/ProgressLine';
import { useReaderSettings } from './readerSettings';
import { usePlayAction } from './usePlayAction';

interface Props {
  chapter: number;
  /** The first ayah on screen below the header (else the one the reader opened at), or null. */
  visibleVerse: () => number | null;
}

/** The reader's floating glass pill: layout, play/pause, bookmark and settings. */
export function PillBar({ chapter, visibleVerse }: Props) {
  const j = useJariya();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const { play, mine, playing, loading, index, total, disabled, error, retry } = usePlayAction(chapter, visibleVerse);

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
          <ErrorCard error={error} onRetry={retry} />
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
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={play}
          style={[styles.play, { backgroundColor: j.buttonFill, opacity: disabled ? 0.5 : 1 }]}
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
