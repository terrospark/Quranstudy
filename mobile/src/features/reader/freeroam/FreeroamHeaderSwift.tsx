import { Button, HStack, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, foregroundStyle, frame, lineLimit, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../../copy';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { GlassHost } from './GlassHost';
import { ReadingModeSwitchSwift } from '../swift/ReadingModeSwitchSwift';
import type { FreeroamHeaderViewProps } from './FreeroamHeader';
import { useContentDimensions } from '../../../ui/primitives/contentWidth';

export const HEADER_BAR_HEIGHT = 52;
export const HEADER_MARGIN = 12;
/** Space between the glass bar and the mode switch capsule under it. */
export const HEADER_GAP = 6;

function Pill({ testID, label, onPress, grow, ink }: { testID: string; label: string; onPress: () => void; grow?: boolean; ink: string }) {
  return (
    <Button
      testID={testID}
      onPress={onPress}
      modifiers={[buttonStyle('bordered'), buttonBorderShape('capsule'), tint(ink), accessibilityLabel(label)]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(ink), lineLimit(1), ...(grow ? [frame({ maxWidth: Infinity })] : [])]}>{label}</Text>
    </Button>
  );
}

/**
 * The header as floating Liquid Glass: back, Juz, page and surah pills and the Study switch in one
 * glass bar; reading on down folds it into a small capsule that names the surah and page.
 */
export function FreeroamHeaderSwift({ page, juz, chapterName, palette, compact, onBack, onOpenJuz, onOpenPage, onOpenSurah, onSearch, onReveal, modeSwitch }: FreeroamHeaderViewProps) {
  const { width } = useContentDimensions();
  const insets = useSafeAreaInsets();
  const top = insets.top + 6;
  const { strip, ink, inkSoft, scheme } = palette;
  return (
    <View testID="freeroam-header" pointerEvents="box-none" style={styles.fill}>
      <GlassHost
        testID="freeroam-header-open"
        width={width - 2 * HEADER_MARGIN}
        height={HEADER_BAR_HEIGHT}
        radius={HEADER_BAR_HEIGHT / 2}
        tint={strip}
        scheme={scheme}
        revealed={!compact}
        hiddenOffset={-(top + HEADER_BAR_HEIGHT + 24)}
        placement={{ position: 'absolute', top, left: HEADER_MARGIN }}
      >
        <SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} color={ink} onPress={onBack} />
        <Pill testID="freeroam-pill-juz" label={juz > 0 ? `Juz ${juz}` : 'Juz'} onPress={onOpenJuz} ink={ink} />
        <Pill testID="freeroam-pill-page" label={String(page)} onPress={onOpenPage} ink={ink} />
        <Pill testID="freeroam-pill-surah" label={chapterName} onPress={onOpenSurah} grow ink={ink} />
        {onSearch ? <SwiftIconButton hitArea systemImage="magnifyingglass" label={copy.search} color={ink} onPress={onSearch} /> : null}
        <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} color={ink} onPress={onBack} />
      </GlassHost>
      {/* Under the bar, in the same stained glass, and tucked away with it. Before, it was placed at the
          top of a zero-height box and drew over the status bar, above the bar it belongs to. */}
      {modeSwitch ? (
        <ReadingModeSwitchSwift
          revealed={!compact}
          floating={{
            width: width - 2 * HEADER_MARGIN,
            placement: { position: 'absolute', top: top + HEADER_BAR_HEIGHT + HEADER_GAP, left: HEADER_MARGIN },
          }}
        />
      ) : null}
      <View pointerEvents="box-none" style={[styles.compactRow, { top }]}>
        <GlassHost testID="freeroam-header-compact" height={36} radius={18} tint={strip} scheme={scheme} revealed={compact} hiddenOffset={-(top + 60)}>
          <Button onPress={onReveal} modifiers={[buttonStyle('plain'), accessibilityLabel(`${chapterName}, page ${page}`)]}>
            <HStack spacing={6}>
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(ink), lineLimit(1)]}>{chapterName}</Text>
              <Text modifiers={[swiftFont('ui', 13), foregroundStyle(inkSoft)]}>{String(page)}</Text>
            </HStack>
          </Button>
        </GlassHost>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, left: 0, right: 0, height: 0 },
  compactRow: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
});
