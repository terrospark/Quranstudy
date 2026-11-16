import { router } from 'expo-router';
import { Button, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, foregroundStyle, frame, lineLimit, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { Glass } from '../../../ui/Glass';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { HEADER_HEIGHT } from '../ReaderHeader';
import { useChipName } from '../readerChrome';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useReaderSettings } from '../readerSettings';
import { ChromeHost } from './chrome';

interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  /** Today's portion in this surah, "2/5", when there is one. */
  portion?: string;
  /** Opens the tafsir for the ayah in view. */
  onTafsir?: () => void;
}

/** The reader's header with native buttons: back, the surah chip, tafsir, the map, more and close. */
export function ReaderHeaderSwift({ chapter, meta, onClose, portion, onTafsir }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const name = useChipName(chapter, meta);
  const { width } = useWindowDimensions();

  return (
    <Glass kind="chrome" strength="bar" radius={0} style={[styles.header, { paddingTop: insets.top, height: insets.top + HEADER_HEIGHT }]}>
      <ChromeHost height={HEADER_HEIGHT} width={width} radius={0} spacing={2}>
        <SwiftIconButton hitArea systemImage="chevron.left" label={copy.readerBack} onPress={onClose} />
        {portion ? (
          <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.ink), accessibilityLabel(`Today’s portion: ${portion.replace('/', ' of ')} ayahs`)]}>
            {portion}
          </Text>
        ) : null}
        <Button
          onPress={() => router.push('/reader/playback')}
          modifiers={[buttonStyle('bordered'), buttonBorderShape('capsule'), tint(j.ink), accessibilityLabel(copy.chipLabel(name))]}
        >
          <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink), lineLimit(1), frame({ maxWidth: Infinity })]}>{name}</Text>
        </Button>
        {onTafsir && (
          <SwiftIconButton hitArea systemImage="text.book.closed" label={copy.readerTafsir} onPress={onTafsir} />
        )}
        <SwiftIconButton hitArea systemImage="map" label={copy.readerMap} onPress={() => router.push('/reader/map')} />
        <SwiftIconButton
          hitArea
          systemImage="ellipsis"
          label={copy.readerMore}
          onPress={() => showReaderMenu(readerMenuItems({ showTranslation, setShowTranslation, push: (p) => router.push(p as never) }))}
        />
        <SwiftIconButton hitArea systemImage="xmark" label={copy.readerClose} onPress={onClose} />
      </ChromeHost>
    </Glass>
  );
}

const styles = StyleSheet.create({
  header: { position: 'absolute', top: 0, left: 0, right: 0, borderTopWidth: 0, borderLeftWidth: 0, borderRightWidth: 0 },
});
