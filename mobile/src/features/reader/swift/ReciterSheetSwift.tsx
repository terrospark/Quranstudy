import { HStack, Image, LazyVStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, foregroundStyle, frame } from '@expo/ui/swift-ui/modifiers';
import { useReciters } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { useReaderSettings } from '../readerSettings';
import type { ReciterId, ReciterKind, ReciterSource } from '../../../api/types';

/** The reciters in SwiftUI, one choice. Picking another stops the recitation of the old one. */
export function ReciterSheetSwift() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();

  const choose = (id: ReciterId, kind: ReciterKind, source: ReciterSource) => {
    if (id === reciterId && kind === reciterKind && source === reciterSource) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id, kind, source);
  };

  return (
    <SwiftSheet testID="reciter-sheet-swift">
      <Text modifiers={[swiftFont('uiSemiBold', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.reciter}</Text>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.reciterSubtitle}</Text>
      {reciters.error ? (
        <SwiftError error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <SwiftLoading label="Loading" />
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          <LazyVStack.ForEach data={reciters.data} keyExtractor={(r) => `${r.source}:${r.kind}:${r.id}`}>
            {({ item: r }) => {
              const selected = r.id === reciterId && r.kind === reciterKind && r.source === reciterSource;
              const detail =
                r.source === 'alquranCloud'
                  ? copy.alQuranCloudRecitation
                  : r.kind === 'chapter'
                    ? [r.style, copy.fullSurahAudio].filter(Boolean).join(' · ')
                    : r.style;
              return (
                <HStack
                  spacing={12}
                  alignment="center"
                  modifiers={[
                    frame({ minHeight: 52 }),
                    ...tappable(detail ? `${r.name}, ${detail}` : r.name, () => choose(r.id, r.kind, r.source)),
                    ...(selected ? [accessibilityAddTraits(['isSelected'])] : []),
                  ]}
                >
                  <VStack alignment="leading" spacing={2}>
                    <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{r.name}</Text>
                    {detail ? <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{detail}</Text> : null}
                  </VStack>
                  <Spacer />
                  {selected ? <Image systemName="checkmark" size={15} color={j.accent} /> : null}
                </HStack>
              );
            }}
          </LazyVStack.ForEach>
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.alQuranCloudRights}</Text>
        </LazyVStack>
      )}
    </SwiftSheet>
  );
}
