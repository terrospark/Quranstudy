import { Button, Image, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  background,
  buttonStyle,
  cornerRadius,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { GlassHost } from './GlassHost';
import { remainingLabel } from './useTimedAutoScroll';
import type { FreeroamBarViewProps } from './FreeroamBar';
import { juzFractionLabel } from './FreeroamBar';
import type { ChromePalette } from './chromePalette';

export const BAR_HEIGHT = 64;
export const BAR_MARGIN = 12;

function BarButton({ symbol, label, onPress, active, palette }: { symbol: SFSymbol; label: string; onPress: () => void; active?: boolean; palette: ChromePalette }) {
  const { ink, inkSoft } = palette;
  return (
    <Button onPress={onPress} modifiers={[buttonStyle('plain'), accessibilityLabel(label), frame({ maxWidth: Infinity })]}>
      <VStack
        spacing={3}
        modifiers={[frame({ maxWidth: Infinity }), padding({ vertical: 6 }), ...(active ? [background(palette.active), cornerRadius(18)] : [])]}
      >
        <Image systemName={symbol} size={20} color={ink} />
        <Text modifiers={[swiftFont('uiMedium', 10), foregroundStyle(active ? ink : inkSoft), lineLimit(1)]}>{label}</Text>
      </VStack>
    </Button>
  );
}

/**
 * The bar as floating Liquid Glass with the six buttons; reading on down folds it into a small
 * capsule with just Play and Auto Scroll (and the time left, while it scrolls), and Auto Scroll's
 * pace controls float above while the bar is open.
 */
export function FreeroamBarSwift({ palette, compact, juzRemaining, autoScroll, actions, translation }: FreeroamBarViewProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { strip, ink, inkSoft, scheme } = palette;
  const hidden = BAR_HEIGHT + insets.bottom + 40;
  const left = `${juzFractionLabel(juzRemaining)} · ${remainingLabel(autoScroll.remainingMs)}`;
  return (
    <View testID="freeroam-bar" pointerEvents="box-none" style={[styles.wrap, { paddingBottom: insets.bottom + 8 }]}>
      {autoScroll.running && !compact ? (
        <GlassHost height={40} radius={20} tint={strip} scheme={scheme} revealed hiddenOffset={0}>
          <SwiftIconButton hitArea systemImage="minus" label={copy.freeroamSlower} color={ink} onPress={autoScroll.slower} />
          <Text
            testID="freeroam-autoscroll-pill"
            modifiers={[swiftFont('uiMedium', 12), foregroundStyle(ink), lineLimit(1), monospacedDigit()]}
          >
            {copy.freeroamRemaining(juzFractionLabel(juzRemaining), remainingLabel(autoScroll.remainingMs))}
          </Text>
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(inkSoft), lineLimit(1)]}>{copy.freeroamPace(autoScroll.minutesPerJuz)}</Text>
          <SwiftIconButton hitArea systemImage="plus" label={copy.freeroamFaster} color={ink} onPress={autoScroll.faster} />
        </GlassHost>
      ) : null}
      <View pointerEvents="box-none" style={[styles.stage, { width: width - 2 * BAR_MARGIN }]}>
        <GlassHost
          testID="freeroam-bar-open"
          width={width - 2 * BAR_MARGIN}
          height={BAR_HEIGHT}
          radius={BAR_HEIGHT / 2}
          tint={strip} scheme={scheme}
          revealed={!compact}
          hiddenOffset={hidden}
          placement={styles.bottom}
        >
          <BarButton symbol={actions.playing ? 'pause.fill' : 'play.fill'} label={copy.freeroamPlay} active={actions.playing} onPress={actions.play} palette={palette} />
          <BarButton symbol="bookmark" label={copy.freeroamBookmarks} onPress={actions.bookmark} palette={palette} />
          <BarButton
            palette={palette}
            symbol={autoScroll.running ? 'pause.circle' : 'arrow.down.circle'}
            label={copy.freeroamAutoScroll}
            active={autoScroll.running}
            onPress={() => (autoScroll.running ? autoScroll.stop() : autoScroll.start())}
          />
          {translation ? (
            <BarButton symbol="character.bubble" label="Translation" active={translation.open} onPress={translation.toggle} palette={palette} />
          ) : (
            <BarButton symbol="square.and.arrow.up" label={copy.freeroamShare} onPress={actions.share} palette={palette} />
          )}
          <BarButton symbol="text.book.closed" label={copy.tafsir} onPress={actions.openTafsir} palette={palette} />
          <BarButton symbol="ellipsis" label={copy.readerMore} onPress={actions.more} palette={palette} />
        </GlassHost>
        <GlassHost testID="freeroam-bar-compact" height={48} radius={24} tint={strip} scheme={scheme} revealed={compact} hiddenOffset={hidden} placement={styles.bottom}>
          <SwiftIconButton hitArea systemImage={actions.playing ? 'pause.fill' : 'play.fill'} label={copy.freeroamPlay} color={ink} onPress={actions.play} />
          <SwiftIconButton
            hitArea
            systemImage={autoScroll.running ? 'pause.circle' : 'arrow.down.circle'}
            label={copy.freeroamAutoScroll}
            color={ink}
            onPress={() => (autoScroll.running ? autoScroll.stop() : autoScroll.start())}
          />
          {autoScroll.running ? (
            <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(ink), lineLimit(1), monospacedDigit(), padding({ trailing: 8 })]}>{left}</Text>
          ) : null}
        </GlassHost>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 8 },
  stage: { height: BAR_HEIGHT, alignItems: 'center' },
  bottom: { position: 'absolute', bottom: 0 },
});
