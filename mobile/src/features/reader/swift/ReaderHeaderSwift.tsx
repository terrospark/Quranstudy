import { router } from '../../../navigation/router';
import { Button, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, foregroundStyle, frame, lineLimit, monospacedDigit, tint, toggleStyle } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { Glass } from '../../../ui/Glass';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { hintDid } from '../../hints/store';
import { useHintOn } from '../../hints/useHint';
import { useSwiftPulse } from '../../hints/swiftPulse';
import { HEADER_HEIGHT, MEANINGS_MIN_WIDTH, portionLabel } from '../ReaderHeader';
import { MODE_SWITCH_HEIGHT } from '../ReadingModeSwitch';
import { useChipName } from '../readerChrome';
import { useStartPortionHere } from '../../river/useStartPortionHere';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useReaderSettings } from '../readerSettings';
import { ChromeHost } from './chrome';
import { ReadingModeSwitchSwift } from './ReadingModeSwitchSwift';
import { useContentDimensions } from '../../../ui/primitives/contentWidth';

interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  /** Today's portion in this surah, "2/5", when there is one. */
  portion?: string;
  /** Opens the tafsir for the ayah in view. */
  onTafsir?: () => void;
  onVoice?: () => void;
  /** Reveals the header with a native spring; omit for chrome that is always shown. */
  revealed?: boolean;
  /** "Page N, Juz' N" under the surah name in the Mushaf layout. */
  mushafSubtitle?: string;
}

/** The surah name: opens the surah map. Breathes while its hint shows, and re-renders only itself for it. */
function SurahChip({ name, subtitle, ink, muted }: { name: string; subtitle?: string; ink: string; muted: string }) {
  const pulse = useSwiftPulse(useHintOn('reader.surah'), 20);
  return (
    <Button
      onPress={() => {
        // Before the navigation, so the hint is still on screen when it is marked done.
        hintDid('reader.surah');
        router.push('/reader/map');
      }}
      modifiers={[buttonStyle('bordered'), buttonBorderShape('capsule'), tint(ink), accessibilityLabel(copy.chipLabel(name)), ...pulse]}
    >
      <VStack>
        <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(ink), lineLimit(1), frame({ maxWidth: Infinity })]}>{`${name} ▾`}</Text>
        {subtitle ? (
          <Text modifiers={[swiftFont('ui', 11), foregroundStyle(muted), lineLimit(1), monospacedDigit(), frame({ maxWidth: Infinity })]}>
            {subtitle}
          </Text>
        ) : null}
      </VStack>
    </Button>
  );
}

/** The reader's header with native buttons: back, the surah chip, tafsir, the map, more and close. */
export function ReaderHeaderSwift({ chapter, meta, onClose, portion, onTafsir, onVoice, revealed, mushafSubtitle }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const layout = useReaderSettings((s) => s.layout);
  const name = useChipName(chapter, meta);
  const startPortion = useStartPortionHere(chapter);
  const { width } = useContentDimensions();
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const setShowWordMeanings = useReaderSettings((s) => s.setShowWordMeanings);
  const roomy = width >= MEANINGS_MIN_WIDTH;

  const isMushaf = layout === 'mushaf';
  const ink = j.ink;
  const muted = j.muted;

  return (
    <Glass
      kind="chrome"
      strength="bar"
      radius={0}
      style={[
        styles.header,
        { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT + MODE_SWITCH_HEIGHT },
      ]}
    >
      <ChromeHost height={HEADER_HEIGHT} width={width} radius={0} spacing={2} revealed={revealed} hiddenOffset={-24}>
        <SwiftIconButton hitArea systemImage="chevron.backward" label={copy.readerBack} color={ink} onPress={onClose} />
        {portion ? (
          <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(ink), accessibilityLabel(portionLabel(portion))]}>
            {portion}
          </Text>
        ) : null}
        <SurahChip name={name} subtitle={mushafSubtitle} ink={ink} muted={muted} />
        {/* The Mushaf keeps just Back and the surah name: the rest is in the bar's More list. */}
        {!isMushaf && roomy && (
          <Toggle
            isOn={showWordMeanings}
            label={copy.readerMeanings}
            onIsOnChange={setShowWordMeanings}
            modifiers={[toggleStyle('button'), tint(j.accent), swiftFont('uiSemiBold', 12), frame({ minHeight: 44 }), accessibilityLabel(copy.readerMeanings)]}
          />
        )}
        {!isMushaf && onTafsir && (
          <SwiftIconButton hitArea systemImage="text.book.closed" label={copy.readerTafsir} color={ink} onPress={onTafsir} />
        )}
        {!isMushaf && (
          <SwiftIconButton
            hitArea
            systemImage="ellipsis"
            label={copy.readerMore}
            color={ink}
            onPress={() => showReaderMenu(readerMenuItems({ translation: { shown: showTranslation, set: setShowTranslation }, push: (p) => router.push(p as never), onVoice, portion: startPortion, meanings: roomy ? undefined : { shown: showWordMeanings, set: setShowWordMeanings } }))}
          />
        )}
      </ChromeHost>
      <ReadingModeSwitchSwift revealed={revealed} />
    </Glass>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 },
});
