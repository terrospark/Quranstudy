import { useMemo, useState } from 'react';
import { HStack, Image, LazyVStack, Spacer, Text, TextField, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityLabel,
  autocorrectionDisabled,
  foregroundStyle,
  frame,
  padding,
  submitLabel,
  textFieldStyle,
} from '@expo/ui/swift-ui/modifiers';
import { useReciters } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from '../readerSettings';
import { currentReciter, groupReciters } from '../reciterCatalog';
import { detailOf, groupTitle } from '../ReciterSheet';
import type { Reciter, ReciterId, ReciterKind, ReciterSource } from '../../../api/types';

/** The reciters in SwiftUI, one choice. Picking another stops the recitation of the old one. */
export function ReciterSheetSwift() {
  const j = useJariya();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();
  const [query, setQuery] = useState('');
  const layout = useReaderSettings((s) => s.layout);
  const offered = useMemo(() => (reciters.data ?? []).filter((r) => reciterFitsLayout(r, layout)), [reciters.data, layout]);
  const groups = useMemo(() => groupReciters(offered, query), [offered, query]);
  const current = reciters.data ? currentReciter(reciters.data, reciterId, reciterKind, reciterSource) : null;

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
      <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.reciter}</Text>
      <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{layoutNeedsWordTimings(layout) ? copy.reciterWordTimedSubtitle : copy.reciterSubtitle}</Text>
      <TextField
        testID="reciter-search-swift"
        placeholder={copy.reciterSearch}
        onTextChange={setQuery}
        modifiers={[textFieldStyle('roundedBorder'), autocorrectionDisabled(), submitLabel('search'), accessibilityLabel(copy.reciterSearch)]}
      />
      {reciters.error ? (
        <SwiftError error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <SwiftLoading label="Loading" />
      ) : (
        <LazyVStack alignment="leading" spacing={0}>
          {current && query === '' ? (
            <VStack alignment="leading" spacing={2} modifiers={[padding({ bottom: 12 }), accessibilityLabel(`${copy.reciterCurrent}, ${current.name}`)]}>
              <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.accent)]}>{copy.reciterCurrent}</Text>
              <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{current.name}</Text>
            </VStack>
          ) : null}
          {groups.length === 0 ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.reciterNoMatch(query.trim())}</Text>
          ) : null}
          {groups.map((g) => (
            <VStack key={g.source} alignment="leading" spacing={0}>
              <HStack modifiers={[padding({ top: 12, bottom: 4 })]}>
                <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{groupTitle(g.source)}</Text>
                <Spacer />
                <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.reciterCount(g.reciters.length)}</Text>
              </HStack>
              <LazyVStack.ForEach data={g.reciters} keyExtractor={(r: Reciter) => `${r.source}:${r.kind}:${r.id}`}>
                {({ item: r }: { item: Reciter }) => {
                  const selected = r.id === reciterId && r.kind === reciterKind && r.source === reciterSource;
                  const detail = detailOf(r);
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
            </VStack>
          ))}
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), padding({ top: 12 })]}>{copy.reciterRights}</Text>
        </LazyVStack>
      )}
    </SwiftSheet>
  );
}
