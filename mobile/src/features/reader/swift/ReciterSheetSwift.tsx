import { HStack, Image, LazyVStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { useReciters } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { useReaderSettings } from '../readerSettings';

/** The reciters in SwiftUI, one choice. Picking another stops the recitation of the old one. */
export function ReciterSheetSwift() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();

  const choose = (id: number) => {
    if (id === reciterId) return;
    void haptics.select();
    // The loaded ayahs belong to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id);
  };

  return (
    <SwiftSheet testID="reciter-sheet-swift">
      <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>Reciters</Text>
      {reciters.error ? (
        <SwiftError error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <SwiftLoading label="Loading" />
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={reciters.data} keyExtractor={(r) => String(r.id)}>
            {({ item: r }) => {
              const selected = r.id === reciterId;
              return (
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    frame({ minHeight: 52 }),
                    ...tappable(r.style ? `${r.name}, ${r.style}` : r.name, () => choose(r.id)),
                    ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                  ]}
                >
                  <VStack alignment="leading" spacing={2}>
                    <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{r.name}</Text>
                    {r.style ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{r.style}</Text> : null}
                  </VStack>
                  <Spacer />
                  {selected ? <Image systemName="checkmark" size={15} color={j.accent} /> : null}
                </HStack>
              );
            }}
          </LazyVStack.ForEach>
        </LazyVStack>
      )}
    </SwiftSheet>
  );
}
