import { Button, Image, ProgressView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  background,
  buttonStyle,
  cornerRadius,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  lineLimit,
  opacity,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { StyleSheet, View } from 'react-native';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { ChromeHost } from '../swift/chrome';
import { dockText } from '../text/dock';
import { playLabel } from './parts';
import type { DockPlayState, ReaderDockNativeProps } from './types';
import { useDockTone } from './tone';
import { useContentDimensions } from '../../../ui/primitives/contentWidth';

const BAR_HEIGHT = 72; // the 60pt controls plus the dock's 6pt padding above and below
const MARGIN = 12;
const MAX_WIDTH = 520;

function Item({
  label,
  a11yLabel,
  symbol,
  glyph,
  on,
  selectable,
  onPress,
  testID,
}: {
  label: string;
  a11yLabel?: string;
  symbol?: SFSymbol;
  glyph?: string;
  on?: boolean;
  /** Carries the selected trait while on. */
  selectable?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const j = useDockTone();
  const ink = on ? j.accent : j.muted;
  return (
    <Button
      testID={testID}
      onPress={onPress}
      modifiers={[
        buttonStyle('plain'),
        accessibilityLabel(a11yLabel ?? label),
        ...(selectable && on ? [accessibilityAddTraits(['isSelected'])] : []),
        frame({ maxWidth: Infinity }),
      ]}
    >
      <VStack spacing={3} modifiers={[frame({ maxWidth: Infinity, minWidth: 44, minHeight: 60, maxHeight: 60 })]}>
        {glyph ? (
          <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(ink), lineLimit(1)]}>{glyph}</Text>
        ) : symbol ? (
          <Image systemName={symbol} size={20} color={ink} />
        ) : null}
        <Text modifiers={[swiftFont('uiSemiBold', 11, label), foregroundStyle(ink), lineLimit(1)]}>{label}</Text>
      </VStack>
    </Button>
  );
}

function Play({ state, onPress, disabled }: { state: DockPlayState; onPress: () => void; disabled?: boolean }) {
  const j = useDockTone();
  return (
    <Button
      testID="dock-play"
      onPress={disabled ? undefined : onPress}
      modifiers={[buttonStyle('plain'), accessibilityLabel(playLabel(state)), disabledModifier(!!disabled)]}
    >
      <VStack
        modifiers={[
          frame({ width: 60, height: 60 }),
          background(j.buttonFill),
          cornerRadius(30),
          ...(disabled ? [opacity(0.5)] : []),
        ]}
      >
        {state === 'loading' ? (
          <ProgressView testID="dock-play-loading" modifiers={[tint(j.buttonInk)]} />
        ) : (
          <Image systemName={state === 'playing' ? 'pause.fill' : 'play.fill'} size={24} color={j.buttonInk} />
        )}
      </VStack>
    </Button>
  );
}

/** The dock drawn with SwiftUI: the same controls, props and order as ReaderDock. */
export function ReaderDockSwift({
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
  const j = useDockTone();
  const { width: screenWidth } = useContentDimensions();
  const width = Math.min(screenWidth, MAX_WIDTH) - MARGIN * 2;
  const pages = motion === 'pages';
  const showMic = micAvailable && !!onMic && !panel;
  return (
    <View
      testID={testID}
      pointerEvents={revealed ? 'box-none' : 'none'}
      accessibilityElementsHidden={!revealed}
      importantForAccessibility={revealed ? 'auto' : 'no-hide-descendants'}
      style={styles.wrap}
    >
      {revealed ? panel : null}
      {showMic ? (
        <View style={styles.mic}>
          <ChromeHost height={44} width={44} radius={22} revealed={revealed}>
            <SwiftIconButton hitArea systemImage="mic.fill" label={dockText.mic} color={j.accent} onPress={() => onMic?.()} />
          </ChromeHost>
        </View>
      ) : null}
      <ChromeHost height={BAR_HEIGHT} width={width} radius={36} spacing={2} revealed={revealed}>
        {wordsAvailable && onToggleWords ? (
          <Item testID="dock-words" label={dockText.words} symbol="list.bullet" on={!!wordsOn} selectable onPress={onToggleWords} />
        ) : motionAvailable ? (
          <Item
            testID="dock-motion"
            label={pages ? dockText.pages : dockText.scroll}
            a11yLabel={pages ? dockText.pagesHint : dockText.scrollHint}
            symbol={pages ? 'book' : 'scroll'}
            on
            onPress={onToggleMotion}
          />
        ) : null}
        {meaningAvailable ? (
          <Item testID="dock-meaning" label={dockText.meaning} symbol="text.bubble" on={meaningOn} selectable onPress={onToggleMeaning} />
        ) : null}
        <Play state={playState} onPress={onPlayPause} disabled={playDisabled} />
        <Item
          testID="dock-panel"
          label={dockText.page}
          a11yLabel={dockText.pagePanel}
          glyph={dockText.aa}
          on={panelOpen}
          selectable
          onPress={onTogglePanel}
        />
        {listenAvailable ? <Item testID="dock-listen" label={dockText.listen} symbol="headphones" onPress={onListen} /> : null}
      </ChromeHost>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: MARGIN, gap: 8 },
  mic: { alignSelf: 'flex-end', marginEnd: 2 },
});
