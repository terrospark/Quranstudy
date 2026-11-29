import { useMemo, useState } from 'react';
import { Button, Divider, HStack, Image, LazyVStack, Spacer, Text, TextField, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  buttonBorderShape,
  buttonStyle,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  multilineTextAlignment,
  opacity,
  padding,
  strokeBorder,
  submitLabel,
  textFieldStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useReciters } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from '../readerSettings';
import { currentReciter, groupPeople, type ReciterPerson } from '../reciterCatalog';
import { arabicName } from '../reciterNames';
import { detailOf, isPicked, recordingName, shownRecording, timingOf } from '../ReciterSheet';
import type { Reciter } from '../../../api/types';

const arabicFont = (size: number) => font({ family: 'AmiriQuran-Regular', size });

/**
 * The reciters in SwiftUI, one row per person in alphabetical order with the Arabic name at the far
 * edge; several recordings by one person are pills in their row. Picking another stops the recitation.
 */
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
  const people = useMemo(() => groupPeople(offered, query), [offered, query]);
  const pick = { id: reciterId, kind: reciterKind, source: reciterSource };
  const current = reciters.data ? currentReciter(reciters.data, reciterId, reciterKind, reciterSource) : null;

  const choose = (r: Reciter) => {
    if (isPicked(r, pick)) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(r.id, r.kind, r.source);
  };

  const row = (p: ReciterPerson, first: boolean) => {
    const shown = shownRecording(p, pick);
    const selected = p.recordings.some((r) => isPicked(r, pick));
    const single = p.recordings.length === 1;
    const detail = single ? detailOf(shown) : timingOf(shown);
    return (
      <VStack alignment="leading" spacing={0}>
        {first ? null : <Divider />}
        <HStack
          spacing={12}
          alignment="center"
          modifiers={[
            frame({ minHeight: 68 }),
            padding({ horizontal: 16, vertical: 10 }),
            background(selected ? j.tintFill : j.card),
            ...(single ? tappable(`${p.name}, ${detail}`, () => choose(shown)) : []),
            ...(single && selected ? [accessibilityAddTraits(['isSelected'])] : []),
          ]}
        >
          <Image systemName={selected ? 'largecircle.fill.circle' : 'circle'} size={22} color={selected ? j.accent : j.outline} />
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[swiftFont('uiSemiBold', 16, p.name), foregroundStyle(j.ink)]}>{p.name}</Text>
            <Text modifiers={[swiftFont('ui', 13, detail), foregroundStyle(j.muted)]}>{detail}</Text>
            {single ? null : (
              <HStack spacing={8} modifiers={[padding({ top: 8 })]}>
                {p.recordings.map((r) => {
                  const on = isPicked(r, pick);
                  const label = recordingName(r);
                  return (
                    <Button
                      key={`${r.source}:${r.kind}:${r.id}`}
                      onPress={() => choose(r)}
                      modifiers={[
                        buttonStyle(on ? 'borderedProminent' : 'bordered'),
                        buttonBorderShape('capsule'),
                        tint(on ? j.accent : j.ink),
                        accessibilityLabel(`${p.name}, ${label}, ${timingOf(r)}`),
                        ...(on ? [accessibilityAddTraits(['isSelected'])] : []),
                      ]}
                    >
                      <Text modifiers={[swiftFont('uiMedium', 14, label), foregroundStyle(on ? j.buttonInk : j.ink)]}>{label}</Text>
                    </Button>
                  );
                })}
              </HStack>
            )}
          </VStack>
          <Spacer />
          {p.arabic ? (
            <Text modifiers={[arabicFont(21), foregroundStyle(selected ? j.accent : j.soft), multilineTextAlignment('trailing'), accessibilityHidden(true)]}>
              {p.arabic}
            </Text>
          ) : null}
        </HStack>
      </VStack>
    );
  };

  const arabicCurrent = current ? arabicName(current) : null;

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
        <LazyVStack alignment="leading" spacing={16}>
          {current && query === '' ? (
            <VStack
              alignment="leading"
              spacing={2}
              modifiers={[
                frame({ maxWidth: Infinity, alignment: 'leading' }),
                padding({ horizontal: 20, top: 16, bottom: 18 }),
                background(j.buttonFill),
                cornerRadius(24),
                accessibilityLabel(`${copy.reciterCurrent}, ${current.name}`),
              ]}
            >
              <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.buttonInk), opacity(0.8)]}>{copy.reciterCurrent}</Text>
              {arabicCurrent ? (
                <HStack>
                  <Spacer />
                  <Text modifiers={[arabicFont(34), foregroundStyle(j.buttonInk)]}>{arabicCurrent}</Text>
                </HStack>
              ) : null}
              <Text modifiers={[swiftFont('uiSemiBold', arabicCurrent ? 17 : 22, current.name), foregroundStyle(j.buttonInk)]}>{current.name}</Text>
              <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.buttonInk), opacity(0.8)]}>{detailOf(current)}</Text>
            </VStack>
          ) : null}
          {people.length === 0 ? (
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.reciterNoMatch(query.trim())}</Text>
          ) : (
            <VStack
              alignment="leading"
              spacing={0}
              modifiers={[
                background(j.card),
                cornerRadius(24),
                strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 24 }),
              ]}
            >
              {people.map((p, i) => (
                <VStack key={p.key} alignment="leading" spacing={0}>
                  {row(p, i === 0)}
                </VStack>
              ))}
            </VStack>
          )}
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.reciterRights}</Text>
        </LazyVStack>
      )}
    </SwiftSheet>
  );
}
