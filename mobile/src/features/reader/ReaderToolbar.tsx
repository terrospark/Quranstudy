import { router } from '../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { Glass } from '../../ui/Glass';
import { Icon, type IconName } from '../../ui/icons';
import { useBookmark } from './readerChrome';
import { useReaderSettings } from './readerSettings';
import { usePlayAction } from './usePlayAction';
import { inMvp } from '../mvp';

interface Props {
  chapter: number;
  /** The first ayah on screen below the header (else the one the reader opened at), or null. */
  visibleVerse: () => number | null;
  /** Shrunk to one round button while the reader scrolls the text down. */
  collapsed?: boolean;
  onExpand?: () => void;
}

/** The reader's floating toolbar: translation, search (when it is in the MVP), the playback sheet, bookmark and settings. */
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
              <Icon name="chevron" mirror={false} color={j.soft} />
            </View>
          </Pressable>
        </Glass>
      ) : (
      <Glass kind="chrome" strength="bar" radius={30} style={styles.bar}>
        <Item
          icon="layout"
          label={showTranslation ? copy.hideTranslation : copy.showTranslation}
          caption={copy.readerTranslation}
          color={j.soft}
          onPress={() => setShowTranslation(!showTranslation)}
        />
        {inMvp('search') ? (
          <Item icon="search" label={copy.search} caption={copy.search} color={j.soft} onPress={() => router.navigate('/search')} />
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.listen}
          onPress={() => router.push('/reader/listen')}
          style={[styles.centre, { backgroundColor: j.buttonFill }]}
        >
          <Icon name="sound" color={j.buttonInk} size={20} />
          <Text maxFontSizeMultiplier={1.2} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.centreCaption, { color: j.buttonInk }]}>
            {copy.listen}
          </Text>
        </Pressable>
        <Item icon="bookmark" label={copy.readerBookmark} caption={copy.bookmarkSave} color={j.soft} onPress={bookmark} />
        <Item icon="settings" label={copy.readerSettings} caption={copy.readerSettingsShort} color={j.soft} onPress={() => router.push('/reader/settings')} />
      </Glass>
      )}
    </View>
  );
}

function Item({ icon, label, caption, color, onPress }: { icon: IconName; label: string; caption: string; color: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.item}>
      <Icon name={icon} color={color} size={19} />
      <Text maxFontSizeMultiplier={1.2} numberOfLines={1} style={[styles.caption, { color }]}>
        {caption}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 10 },
  error: { alignSelf: 'stretch' },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 },
  item: { minWidth: 50, height: 48, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  caption: { fontFamily: 'Inter-Medium', fontSize: 12, lineHeight: 14 },
  collapsed: { width: 52, height: 52 },
  collapsedButton: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  up: { transform: [{ rotate: '-90deg' }] },
  centre: { width: 54, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', gap: 1 },
  centreCaption: { fontFamily: 'Inter-SemiBold', fontSize: 12, lineHeight: 14 },
});
