import { router } from '../../../navigation/router';
import { Button, Image } from '@expo/ui/swift-ui';
import { accessibilityLabel, buttonBorderShape, buttonStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { ErrorCard } from '../../../ui/ErrorCard';
import { SwiftIconButton } from '../../../ui/swift';
import { useBookmark } from '../readerChrome';
import { useReaderSettings } from '../readerSettings';
import { usePlayAction } from '../usePlayAction';
import { ChromeHost } from './chrome';
import { inMvp } from '../../mvp';

const HEIGHT = 64;

interface Props {
  chapter: number;
  /** The first ayah on screen below the header (else the one the reader opened at), or null. */
  visibleVerse: () => number | null;
  /** Shrunk to one round button while the reader scrolls the text down. */
  collapsed?: boolean;
  onExpand?: () => void;
  /** Reveals the toolbar with a native spring; omit for chrome that is always shown. */
  revealed?: boolean;
}

/** The reader's floating toolbar with native buttons: translation, search (when it is in the MVP), the playback sheet, bookmark and settings. */
export function ReaderToolbarSwift({ chapter, visibleVerse, collapsed, onExpand, revealed }: Props) {
  const j = useJariya();
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const setShowTranslation = useReaderSettings((s) => s.setShowTranslation);
  const { mine, error, retry } = usePlayAction(chapter, visibleVerse);
  const bookmark = useBookmark(chapter, visibleVerse);

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      {/* A failed audio fetch says why and offers a retry; the card stays React Native. */}
      {error && !mine && !collapsed && (
        <View style={styles.error}>
          <ErrorCard error={error} message={copy.errorAudio} onRetry={retry} />
        </View>
      )}
      {collapsed ? (
        <ChromeHost height={52} width={52} radius={26} revealed={revealed} hiddenOffset={24}>
          <SwiftIconButton hitArea systemImage="chevron.up" label={copy.readerShowToolbar} onPress={() => onExpand?.()} />
        </ChromeHost>
      ) : (
      <ChromeHost height={HEIGHT} radius={30} spacing={6} revealed={revealed} hiddenOffset={24}>
        <SwiftIconButton
          hitArea
          systemImage="rectangle.grid.1x2"
          label={showTranslation ? copy.hideTranslation : copy.showTranslation}
          onPress={() => setShowTranslation(!showTranslation)}
        />
        {inMvp('search') ? (
          <SwiftIconButton hitArea systemImage="magnifyingglass" label={copy.search} onPress={() => router.navigate('/search')} />
        ) : null}
        <Button
          onPress={() => router.push('/reader/listen')}
          modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('circle'), tint(j.buttonFill), accessibilityLabel(copy.listen)]}
        >
          <Image systemName="speaker.wave.2.fill" size={18} color={j.buttonInk} />
        </Button>
        <SwiftIconButton hitArea systemImage="bookmark" label={copy.readerBookmark} onPress={bookmark} />
        <SwiftIconButton hitArea systemImage="slider.horizontal.3" label={copy.readerSettings} onPress={() => router.push('/reader/settings')} />
      </ChromeHost>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: { alignItems: 'center', gap: 10 },
  error: { alignSelf: 'stretch' },
});
