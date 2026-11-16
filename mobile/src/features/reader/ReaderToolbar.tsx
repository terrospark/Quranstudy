import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { useBookmark } from './readerChrome';
import { useReaderSettings } from './readerSettings';
import { usePlayAction } from './usePlayAction';

interface Props {
  chapter: number;
  /** The first ayah on screen below the header (else the one the reader opened at), or null. */
  visibleVerse: () => number | null;
  /** Shrunk to one round button while the reader scrolls the text down. */
  collapsed?: boolean;
  onExpand?: () => void;
}

/** The reader's floating toolbar: translation, search, the playback sheet, bookmark and settings. */
export function ReaderToolbar({ chapter, visibleVerse, collapsed, onExpand }: Props) {
  const j = useJariya();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const { mine, error, retry } = usePlayAction(chapter, visibleVerse);

  const bookmark = useBookmark(chapter, visibleVerse);

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      {/* A failed audio fetch says why and offers a retry; Play stays disabled meanwhile. */}
      {error && !mine && !collapsed && (
        <View style={styles.error}>
          <ErrorCard error={error} message={copy.errorAudio} onRetry={retry} />
        </View>
      )}
      {collapsed ? (
        <Glass kind="chrome" strength="bar" radius={26} style={styles.collapsed}>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerShowToolbar} onPress={onExpand} style={styles.collapsedButton}>
            <View style={styles.up}>
              <Icon name="chevron" color={j.soft} />
            </View>
          </Pressable>
        </Glass>
      ) : (
      <Glass kind="chrome" strength="bar" radius={30} style={styles.bar}>
        <Item
          icon="layout"
          label={showTranslation ? 'Hide translation' : 'Show translation'}
          color={j.soft}
          onPress={() => setShowTranslation(!showTranslation)}
        />
        <Item icon="search" label="Search" color={j.soft} onPress={() => router.navigate('/search')} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Playback options"
          onPress={() => router.push('/reader/playback')}
          style={[styles.centre, { backgroundColor: j.buttonFill }]}
        >
          <Icon name="sound" color={j.buttonInk} />
        </Pressable>
        <Item icon="bookmark" label="Bookmark" color={j.soft} onPress={bookmark} />
        <Item icon="settings" label="Reader settings" color={j.soft} onPress={() => router.push('/reader/settings')} />
      </Glass>
      )}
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
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, padding: 6 },
  item: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  collapsed: { width: 52, height: 52 },
  collapsedButton: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  up: { transform: [{ rotate: '-90deg' }] },
  centre: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
