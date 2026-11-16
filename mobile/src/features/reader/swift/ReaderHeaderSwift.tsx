import { Button, Host, HStack, Text, ZStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, background, buttonStyle, foregroundStyle, frame, lineLimit, multilineTextAlignment } from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftIconButton, swiftFont } from '../../../ui/swift';
import { HEADER_HEIGHT } from '../ReaderHeader';
import { readerMenuItems, showReaderMenu } from '../readerMenu';
import { useReaderSettings } from '../readerSettings';
import { useBookmark } from '../readerChrome';

interface Props {
  chapter: number;
  meta: Chapter | undefined;
  onClose: () => void;
  visibleVerse?: () => number | null;
  onTafsir?: () => void;
}

/** Plain SwiftUI Back / surah / Aa / more reader header. */
export function ReaderHeaderSwift({ chapter, meta, onClose, visibleVerse = () => null, onTafsir }: Props) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const bookmark = useBookmark(chapter, visibleVerse);
  const name = meta?.nameSimple ?? `Surah ${chapter}`;
  const openMore = () =>
    showReaderMenu(
      readerMenuItems({
        showTranslation,
        setShowTranslation,
        push: (path) => router.push(path as never),
        infoPath: `/reader/info?chapter=${chapter}`,
        onTafsir,
        onBookmark: bookmark,
      }),
    );

  return (
    <Host
      testID="swiftui-reader-header"
      style={{ width, height: insets.top + HEADER_HEIGHT }}
      colorScheme={j.dark ? 'dark' : 'light'}
      seedColor={j.accent}
    >
      <ZStack modifiers={[frame({ width, height: HEADER_HEIGHT }), background(j.bg)]}>
        <Text
          modifiers={[
            swiftFont('display', 16),
            foregroundStyle(j.ink),
            frame({ width: Math.max(0, width - 176), height: 44 }),
            multilineTextAlignment('center'),
            lineLimit(1),
            accessibilityLabel(name),
          ]}
        >
          {name}
        </Text>
        <HStack spacing={0} alignment="center" modifiers={[frame({ width, height: HEADER_HEIGHT })]}>
          <SwiftIconButton hitArea systemImage="chevron.left" label={copy.readerBack} onPress={onClose} />
          <Text modifiers={[frame({ maxWidth: Infinity })]} />
          <Button
            onPress={() => router.push('/reader/settings')}
            modifiers={[buttonStyle('plain'), accessibilityLabel('Reader settings'), frame({ width: 44, height: 44 })]}
          >
            <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink)]}>Aa</Text>
          </Button>
          <SwiftIconButton hitArea systemImage="ellipsis" label={copy.readerMore} onPress={openMore} />
        </HStack>
      </ZStack>
    </Host>
  );
}
