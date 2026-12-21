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
import { useSwiftPulse } from '../../hints/swiftPulse';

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
  hinted,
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
  /** Its hint is showing: a ring and a slow breath. */
  hinted?: boolean;
  onPress: () => void;
  testID: string;
}) {
  const j = useDockTone();
  const pulse = useSwiftPulse(!!hinted, 18);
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
        ...pulse,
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

function Play({ state, onPress, disabled, hinted }: { state: DockPlayState; onPress: () => void; disabled?: boolean; hinted?: boolean }) {
  const j = useDockTone();
  const pulse = useSwiftPulse(!!hinted, 30);
  return (
    <Button
      testID="dock-play"
      onPress={disabled ? undefined : onPress}
      modifiers={[buttonStyle('plain'), accessibilityLabel(playLabel(state)), disabledModifier(!!disabled), ...pulse]}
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

function Mic({ hinted, onPress }: { hinted: boolean; onPress: () => void }) {
  const j = useDockTone();
  const pulse = useSwiftPulse(hinted, 22);
  return <SwiftIconButton hitArea systemImage="mic.fill" label={dockText.mic} color={j.accent} onPress={onPress} modifiers={pulse} />;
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
  hinted = null,
  panel,
  testID = 'reader-dock',
}: ReaderDockNativeProps) {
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
            <Mic hinted={hinted === 'mic'} onPress={() => onMic?.()} />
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
        <Play state={playState} onPress={onPlayPause} disabled={playDisabled} hinted={hinted === 'play'} />
        <Item
          testID="dock-panel"
          label={dockText.page}
          a11yLabel={dockText.pagePanel}
          glyph={dockText.aa}
          on={panelOpen}
          selectable
          hinted={hinted === 'panel'}
          onPress={onTogglePanel}
        />
        {listenAvailable ? <Item testID="dock-listen" label={dockText.listen} symbol="headphones" hinted={hinted === 'listen'} onPress={onListen} /> : null}
      </ChromeHost>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center', paddingHorizontal: MARGIN, gap: 8 },
  mic: { alignSelf: 'flex-end', marginEnd: 2 },
});
