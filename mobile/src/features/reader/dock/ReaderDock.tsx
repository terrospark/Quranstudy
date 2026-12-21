import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../../../haptics';
import { Glass } from '../../../ui/Glass';
import { HintPulse } from '../../hints/HintPulse';
import { Icon } from '../../../ui/icons';
import { dockText } from '../text/dock';
import { copy } from '../../../copy';
import { Slide } from '../freeroam/Slide';
import { DockItem, PlayButton, Reveal } from './parts';
import type { ReaderDockNativeProps } from './types';
import { useDockTone } from './tone';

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
  onExpand,
  hinted = null,
  panel,
  testID = 'reader-dock',
}: ReaderDockNativeProps) {
  const j = useDockTone();
  const pages = motion === 'pages';
  const showMic = micAvailable && !!onMic && !panel;
  // Folded, the dock keeps Play and a way back to everything else; without onExpand it just hides.
  const folded = !revealed && !!onExpand;
  return (
    <View pointerEvents="box-none" style={styles.wrap}>
    <Slide shown={revealed} offset={28}>
    <Reveal revealed={revealed} style={styles.stack}>
      {panel}
      {showMic ? (
        <HintPulse on={hinted === 'mic'} radius={22} style={styles.micSlot}>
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
        </HintPulse>
      ) : null}
      <Glass kind="chrome" strength="bar" backing={0.72} radius={36} style={styles.bar} testID={testID}>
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
          <PlayButton state={playState} onPress={onPlayPause} disabled={playDisabled} size={60} hinted={hinted === 'play'} style={styles.play} />
          <DockItem
            testID="dock-panel"
            label={dockText.page}
            a11yLabel={dockText.pagePanel}
            glyph={dockText.aa}
            on={panelOpen}
            state="expanded"
            hinted={hinted === 'panel'}
            onPress={onTogglePanel}
          />
          {listenAvailable ? <DockItem testID="dock-listen" label={dockText.listen} icon="sound" hinted={hinted === 'listen'} onPress={onListen} /> : null}
        </View>
      </Glass>
    </Reveal>
    </Slide>
    {onExpand ? (
      <Slide shown={folded} offset={20} style={styles.pillRow}>
        <Glass kind="chrome" strength="bar" backing={0.72} radius={28} style={styles.pill} testID={`${testID}-pill`}>
          <View
            accessibilityRole="toolbar"
            accessibilityElementsHidden={!folded}
            importantForAccessibility={folded ? 'auto' : 'no-hide-descendants'}
            style={styles.pillRow2}
          >
            <PlayButton state={playState} onPress={onPlayPause} disabled={playDisabled} size={44} />
            <Pressable
              testID="dock-expand"
              accessibilityRole="button"
              accessibilityLabel={copy.readerShowToolbar}
              onPress={() => {
                void haptics.tick();
                onExpand();
              }}
              hitSlop={6}
              style={({ pressed }) => [styles.expand, pressed && styles.pressed]}
            >
              <View style={styles.chevronUp}>
                <Icon name="chevron" color={j.muted} size={20} mirror={false} />
              </View>
            </Pressable>
          </View>
        </Glass>
      </Slide>
    ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 12 },
  stack: { gap: 8 },
  pillRow: { position: 'absolute', left: 0, right: 0, bottom: 8, alignItems: 'center' },
  pill: { borderRadius: 28 },
  pillRow2: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 6 },
  expand: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  chevronUp: { transform: [{ rotate: '-90deg' }] },
  bar: { borderRadius: 36 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 2, padding: 6 },
  play: { marginHorizontal: 4 },
  micSlot: { alignSelf: 'flex-end', marginEnd: 2 },
  mic: { width: 44, height: 44, borderRadius: 22 },
  micButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.6, transform: [{ scale: 0.94 }] },
});
