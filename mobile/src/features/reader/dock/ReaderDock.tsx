import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { dockText } from '../text/dock';
import { DockItem, PlayButton, Reveal } from './parts';
import type { ReaderDockNativeProps } from './types';

/**
 * The reader's single glass dock: Pages/Scroll (or Study's Words), Meaning, Play, "Aa Page", Listen,
 * with the round mic above its trailing end and the open "Aa Page" panel stacked above it.
 * It lays itself out as a block with 12pt side margins; the screen places it at the bottom.
 */
export function ReaderDock({
  motion,
  onToggleMotion,
  motionAvailable = true,
  wordsAvailable = false,
  wordsOn,
  onToggleWords,
  meaningOn,
  onToggleMeaning,
  meaningAvailable = true,
  playState,
  onPlayPause,
  playDisabled,
  panelOpen,
  onTogglePanel,
  onListen,
  listenAvailable = true,
  micAvailable = false,
  onMic,
  revealed = true,
  panel,
  testID = 'reader-dock',
}: ReaderDockNativeProps) {
  const j = useJariya();
  const pages = motion === 'pages';
  const showMic = micAvailable && !!onMic && !panel;
  return (
    <Reveal revealed={revealed} style={styles.wrap}>
      {panel}
      {showMic ? (
        <Glass kind="chrome" strength="bar" radius={22} style={styles.mic}>
          <Pressable
            testID="dock-mic"
            accessibilityRole="button"
            accessibilityLabel={dockText.mic}
            onPress={() => {
              void haptics.tick();
              onMic?.();
            }}
            style={({ pressed }) => [styles.micButton, pressed && styles.pressed]}
          >
            <Icon name="mic" color={j.accent} size={20} mirror={false} />
          </Pressable>
        </Glass>
      ) : null}
      <Glass kind="chrome" strength="bar" radius={36} style={styles.bar} testID={testID}>
        <View accessibilityRole="toolbar" accessibilityLabel={dockText.toolbar} style={styles.row}>
          {wordsAvailable && onToggleWords ? (
            <DockItem testID="dock-words" label={dockText.words} icon="list" on={!!wordsOn} state="selected" onPress={onToggleWords} />
          ) : motionAvailable ? (
            <DockItem
              testID="dock-motion"
              label={pages ? dockText.pages : dockText.scroll}
              a11yLabel={pages ? dockText.pagesHint : dockText.scrollHint}
              icon={pages ? 'book' : 'layout'}
              on
              onPress={onToggleMotion}
            />
          ) : null}
          {meaningAvailable ? (
            <DockItem testID="dock-meaning" label={dockText.meaning} icon="language" on={meaningOn} state="selected" onPress={onToggleMeaning} />
          ) : null}
          <PlayButton state={playState} onPress={onPlayPause} disabled={playDisabled} size={60} style={styles.play} />
          <DockItem
            testID="dock-panel"
            label={dockText.page}
            a11yLabel={dockText.pagePanel}
            glyph={dockText.aa}
            on={panelOpen}
            state="expanded"
            onPress={onTogglePanel}
          />
          {listenAvailable ? <DockItem testID="dock-listen" label={dockText.listen} icon="sound" onPress={onListen} /> : null}
        </View>
      </Glass>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 12, gap: 8 },
  bar: { borderRadius: 36 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 6 },
  play: { marginHorizontal: 4 },
  mic: { alignSelf: 'flex-end', marginEnd: 2, width: 44, height: 44, borderRadius: 22 },
  micButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
});
