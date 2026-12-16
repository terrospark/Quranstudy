import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../../../haptics';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { quranLtr } from '../../../ui/quranDirection';
import { dockText } from '../text/dock';
import { useGuideTarget } from '../guide/targets';
import { DockItem, PlayButton, Reveal } from './parts';
import type { ReaderRailProps } from './types';
import { useDockTone } from './tone';

/**
 * The iPad-landscape rail: the dock's controls stacked in a glass column, 16pt from the left edge
 * and centred on the screen's height. It fills its parent without taking touches outside the rail,
 * and stays physically on the left in every interface language.
 */
export function ReaderRail({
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
  tajweedOn,
  onToggleTajweed,
  revealed = true,
  testID = 'reader-rail',
}: ReaderRailProps) {
  const j = useDockTone();
  const pages = motion === 'pages';
  const playTarget = useGuideTarget('play');
  const panelTarget = useGuideTarget('panel');
  const micTarget = useGuideTarget('mic');
  return (
    <Reveal revealed={revealed} style={[StyleSheet.absoluteFill, quranLtr, styles.wrap]}>
      <Glass kind="chrome" strength="bar" radius={30} style={styles.rail} testID={testID}>
        <View accessibilityRole="toolbar" accessibilityLabel={dockText.toolbar} style={styles.column}>
          {wordsAvailable && onToggleWords ? (
            <DockItem rail testID="dock-words" label={dockText.words} icon="list" on={!!wordsOn} state="selected" onPress={onToggleWords} />
          ) : motionAvailable ? (
            <DockItem
              rail
              testID="dock-motion"
              label={pages ? dockText.pages : dockText.scroll}
              a11yLabel={pages ? dockText.pagesHint : dockText.scrollHint}
              icon={pages ? 'book' : 'layout'}
              on
              onPress={onToggleMotion}
            />
          ) : null}
          {meaningAvailable ? (
            <DockItem rail testID="dock-meaning" label={dockText.meaning} icon="language" on={meaningOn} state="selected" onPress={onToggleMeaning} />
          ) : null}
          <PlayButton targetRef={playTarget} state={playState} onPress={onPlayPause} disabled={playDisabled} size={56} style={styles.play} />
          {onToggleTajweed ? (
            <DockItem
              rail
              testID="dock-tajweed"
              label={dockText.tajweed}
              glyph={dockText.aa}
              on={!!tajweedOn}
              state="selected"
              onPress={onToggleTajweed}
            />
          ) : (
            <DockItem
              rail
              targetRef={panelTarget}
              testID="dock-panel"
              label={dockText.page}
              a11yLabel={dockText.pagePanel}
              glyph={dockText.aa}
              on={panelOpen}
              state="expanded"
              onPress={onTogglePanel}
            />
          )}
          {listenAvailable ? <DockItem rail testID="dock-listen" label={dockText.listen} icon="sound" onPress={onListen} /> : null}
          {micAvailable && onMic ? (
            <Pressable
              ref={micTarget}
            testID="dock-mic"
              accessibilityRole="button"
              accessibilityLabel={dockText.mic}
              onPress={() => {
                void haptics.tick();
                onMic();
              }}
              style={({ pressed }) => [styles.mic, pressed && styles.pressed]}
            >
              <Icon name="mic" color={j.accent} size={20} mirror={false} />
            </Pressable>
          ) : null}
        </View>
      </Glass>
    </Reveal>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16 },
  rail: { width: 68, borderRadius: 30 },
  column: { alignItems: 'center', gap: 4, padding: 6 },
  play: { marginVertical: 4 },
  mic: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 18 },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
});
