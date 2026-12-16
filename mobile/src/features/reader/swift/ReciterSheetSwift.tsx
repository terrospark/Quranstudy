import { useEffect, useMemo, useState } from 'react';
import { router } from '../../../navigation/router';
import { HStack, Image, LazyVStack, ScrollView, Spacer, Text, TextField, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  autocorrectionDisabled,
  background,
  clipShape,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  lineLimit,
  multilineTextAlignment,
  padding,
  strokeBorder,
  submitLabel,
  textFieldStyle,
} from '@expo/ui/swift-ui/modifiers';
import { useReciters } from '../../../api/queries';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { useGlassOn } from '../../../ui/a11y';
import { liquidGlassAvailable } from '../../../ui/native/liquidGlass';
import { SwiftError, SwiftLoading, SwiftSheet, swiftFont, tappable } from '../../../ui/swift';
import { layoutNeedsWordTimings, reciterFitsLayout, useReaderSettings } from '../readerSettings';
import { emptyLine, filterPeople, heroDetail, RECITER_FILTERS, stylesOf, type ReciterFilter } from '../reciterBoard';
import { currentReciter, groupPeople, type ReciterPerson } from '../reciterCatalog';
import { useReciterFavourites } from '../reciterFavourites';
import { arabicName } from '../reciterNames';
import { sampleKey, useReciterSample } from '../reciterSample';
import { detailOf, isPicked, recordingName, shownRecording, timingOf } from '../ReciterSheet';
import { reciterText } from '../reciterText';
import type { Reciter } from '../../../api/types';

const arabicFont = (size: number) => font({ family: 'NotoKufiArabic-Regular', size });
const selectedTrait = (on: boolean) => (on ? [accessibilityAddTraits(['isSelected'])] : []);

/**
 * The reciters in SwiftUI, one row per person in alphabetical order: a sample to hear, the name with
 * its Arabic spelling, and a heart to keep them. The reciter now reading sits on top with their
 * styles to switch between. Picking another stops the recitation.
 */
export function ReciterSheetSwift() {
  const j = useJariya();
  const glass = useGlassOn() && liquidGlassAvailable();
  const reciterId = useReaderSettings((s) => s.reciterId);
  const reciterKind = useReaderSettings((s) => s.reciterKind);
  const reciterSource = useReaderSettings((s) => s.reciterSource);
  const setReciter = useReaderSettings((s) => s.setReciter);
  const reciters = useReciters();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<ReciterFilter>('all');
  const favourites = useReciterFavourites((s) => s.keys);
  const toggleFavourite = useReciterFavourites((s) => s.toggle);
  const sample = useReciterSample((s) => s.key);
  const layout = useReaderSettings((s) => s.layout);
  const offered = useMemo(() => (reciters.data ?? []).filter((r) => reciterFitsLayout(r, layout)), [reciters.data, layout]);
  const everyone = useMemo(() => groupPeople(offered, ''), [offered]);
  const people = useMemo(() => filterPeople(groupPeople(offered, query), filter, favourites), [offered, query, filter, favourites]);
  const pick = { id: reciterId, kind: reciterKind, source: reciterSource };
  const current = reciters.data ? currentReciter(reciters.data, reciterId, reciterKind, reciterSource) : null;
  const currentRecordings = everyone.find((p) => p.recordings.some((r) => isPicked(r, pick)))?.recordings ?? (current ? [current] : []);

  // The sample belongs to this list: it falls silent when the list closes.
  useEffect(() => () => useReciterSample.getState().close(), []);

  const choose = (r: Reciter) => {
    if (isPicked(r, pick)) return;
    void haptics.select();
    // The loaded audio belongs to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(r.id, r.kind, r.source);
  };
  const hear = (r: Reciter) => {
    void haptics.select();
    void useReciterSample.getState().toggle(r);
  };

  const row = (p: ReciterPerson) => {
    const shown = shownRecording(p, pick);
    const selected = p.recordings.some((r) => isPicked(r, pick));
    const detail = p.recordings.length === 1 ? detailOf(shown) : timingOf(shown);
    const styleNames = stylesOf(p);
    const under = selected ? reciterText.readingNow : styleNames.length > 0 ? styleNames.join(' · ') : timingOf(shown);
    const playing = sample === sampleKey(shown);
    const favourite = favourites.includes(p.key);
    return (
      <HStack
        spacing={10}
        alignment="center"
        modifiers={[
          frame({ minHeight: 62 }),
          padding({ leading: 8, trailing: 4 }),
          ...(selected ? [background(j.tintFill), cornerRadius(18)] : []),
        ]}
      >
        <HStack
          modifiers={[
            frame({ width: 44, height: 44 }),
            ...(selected
              ? [background(j.accent), clipShape('circle')]
              : [strokeBorder({ content: j.outline, style: { lineWidth: 1 }, shape: 'circle' })]),
            ...tappable(playing ? reciterText.stopSampleOf(p.name) : reciterText.hearSample(p.name), () => hear(shown)),
            ...selectedTrait(playing),
          ]}
        >
          <Image systemName={playing ? 'waveform' : 'play.fill'} size={playing ? 18 : 15} color={selected ? j.buttonInk : j.ink} />
        </HStack>
        <VStack
          alignment="leading"
          spacing={2}
          modifiers={[
            frame({ maxWidth: Infinity, minHeight: 62, alignment: 'leading' }),
            ...tappable(`${p.name}, ${detail}`, () => choose(shown)),
            ...selectedTrait(selected),
          ]}
        >
          <Text modifiers={[swiftFont('uiSemiBold', 15, p.name), foregroundStyle(j.ink), lineLimit(1)]}>{p.name}</Text>
          <HStack spacing={8} alignment="center">
            {p.arabic ? (
              <Text modifiers={[arabicFont(12), foregroundStyle(j.muted), lineLimit(1), accessibilityHidden(true)]}>{p.arabic}</Text>
            ) : null}
            <Text modifiers={[swiftFont('ui', 12, under), foregroundStyle(j.muted), lineLimit(1)]}>{under}</Text>
          </HStack>
        </VStack>
        <HStack
          modifiers={[
            frame({ width: 44, height: 44 }),
            ...tappable(favourite ? reciterText.removeFavourite(p.name) : reciterText.addFavourite(p.name), () => {
              void haptics.select();
              toggleFavourite(p.key);
            }),
            ...selectedTrait(favourite),
          ]}
        >
          <Image systemName={favourite ? 'heart.fill' : 'heart'} size={20} color={favourite ? j.gold : j.muted} />
        </HStack>
      </HStack>
    );
  };

  const arabicCurrent = current ? arabicName(current) : null;
  const heroPlaying = current !== null && sample === sampleKey(current);

  return (
    <SwiftSheet testID="reciter-sheet-swift">
      <HStack alignment="center" spacing={0}>
        <HStack modifiers={[frame({ width: 44, height: 44 }), ...tappable(copy.readerClose, () => router.back())]}>
          <Image systemName="chevron.down" size={18} color={j.ink} />
        </HStack>
        <VStack alignment="center" spacing={1} modifiers={[frame({ maxWidth: Infinity })]}>
          <Text modifiers={[swiftFont('uiSemiBold', 15), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{reciterText.title}</Text>
          <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), multilineTextAlignment('center')]}>
            {layoutNeedsWordTimings(layout) ? copy.reciterWordTimedSubtitle : reciterText.tapToSwitch}
          </Text>
        </VStack>
        <Spacer minLength={44} />
      </HStack>
      {current ? (
        <VStack
          testID="reciter-current"
          alignment="leading"
          spacing={10}
          modifiers={[
            frame({ maxWidth: Infinity, alignment: 'leading' }),
            padding({ horizontal: 16, top: 14, bottom: 16 }),
            ...(glass
              ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: 28 })]
              : [
                  background(j.bg),
                  cornerRadius(28),
                  strokeBorder({ content: j.glassEdge, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 28 }),
                ]),
          ]}
        >
          <HStack alignment="center" spacing={6}>
            <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.muted)]}>{reciterText.readingForYou}</Text>
            <Spacer />
            <Image systemName="circle.fill" size={8} color={j.gold} modifiers={[accessibilityHidden(true)]} />
            <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{heroPlaying ? reciterText.playingSample : reciterText.ready}</Text>
          </HStack>
          <HStack alignment="center" spacing={14}>
            <HStack
              testID="reciter-hero-sample"
              modifiers={[
                frame({ width: 60, height: 60 }),
                background(j.accent),
                clipShape('circle'),
                ...tappable(heroPlaying ? reciterText.stopSample : reciterText.hearSample(current.name), () => hear(current)),
                ...selectedTrait(heroPlaying),
              ]}
            >
              <Image systemName={heroPlaying ? 'pause.fill' : 'play.fill'} size={24} color={j.buttonInk} />
            </HStack>
            <VStack alignment="leading" spacing={0} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
              {arabicCurrent ? (
                <Text modifiers={[arabicFont(17), foregroundStyle(j.accent), lineLimit(1), accessibilityHidden(true)]}>{arabicCurrent}</Text>
              ) : null}
              <Text modifiers={[swiftFont('uiSemiBold', 16, current.name), foregroundStyle(j.ink), lineLimit(1)]}>{current.name}</Text>
              <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), padding({ top: 2 })]}>{heroDetail(current)}</Text>
            </VStack>
          </HStack>
          {currentRecordings.length > 1 ? (
            <HStack
              spacing={0}
              modifiers={[
                padding({ horizontal: 3 }),
                frame({ height: 44 }),
                strokeBorder({ content: j.outline, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 22 }),
                accessibilityLabel(reciterText.styleGroup),
              ]}
            >
              {currentRecordings.map((r) => {
                const on = isPicked(r, pick);
                const label = recordingName(r);
                return (
                  <HStack
                    key={sampleKey(r)}
                    modifiers={[
                      frame({ maxWidth: Infinity, minHeight: 44, maxHeight: 44 }),
                      ...tappable(`${r.name}, ${label}, ${timingOf(r)}`, () => choose(r)),
                      ...selectedTrait(on),
                    ]}
                  >
                    <Text
                      modifiers={[
                        swiftFont('uiSemiBold', 13, label),
                        foregroundStyle(on ? j.buttonInk : j.muted),
                        lineLimit(1),
                        frame({ maxWidth: Infinity, minHeight: 36, maxHeight: 36 }),
                        ...(on ? [background(j.accent), cornerRadius(18)] : []),
                      ]}
                    >
                      {label}
                    </Text>
                  </HStack>
                );
              })}
            </HStack>
          ) : null}
        </VStack>
      ) : null}
      <HStack
        spacing={8}
        alignment="center"
        modifiers={[
          padding({ horizontal: 14 }),
          frame({ height: 44 }),
          background(j.card),
          cornerRadius(22),
          strokeBorder({ content: j.outline, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 22 }),
        ]}
      >
        <Image systemName="magnifyingglass" size={16} color={j.muted} modifiers={[accessibilityHidden(true)]} />
        <TextField
          testID="reciter-search-swift"
          placeholder={reciterText.searchPlaceholder}
          onTextChange={setQuery}
          modifiers={[textFieldStyle('plain'), autocorrectionDisabled(), submitLabel('search'), accessibilityLabel(copy.reciterSearch)]}
        />
      </HStack>
      <ScrollView axes="horizontal" showsIndicators={false}>
        <HStack spacing={6} testID="reciter-filters">
          {RECITER_FILTERS.map((f) => {
            const on = f.value === filter;
            return (
              <HStack
                key={f.value}
                testID={`reciter-filter-${f.value}`}
                modifiers={[
                  frame({ minWidth: 44, minHeight: 44 }),
                  ...tappable(f.label, () => {
                    if (on) return;
                    void haptics.select();
                    setFilter(f.value);
                  }),
                  ...selectedTrait(on),
                ]}
              >
                <Text
                  modifiers={[
                    swiftFont('uiSemiBold', 13, f.label),
                    foregroundStyle(on ? j.buttonInk : j.ink),
                    lineLimit(1),
                    padding({ horizontal: 14 }),
                    frame({ height: 36 }),
                    ...(on
                      ? [background(j.accent), cornerRadius(18)]
                      : [strokeBorder({ content: j.outline, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 18 })]),
                  ]}
                >
                  {f.label}
                </Text>
              </HStack>
            );
          })}
        </HStack>
      </ScrollView>
      {reciters.error ? (
        <SwiftError error={reciters.error} message={copy.errorReciters} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <SwiftLoading label="Loading" />
      ) : (
        <LazyVStack alignment="leading" spacing={16}>
          {people.length === 0 ? (
            <Text
              testID="reciter-empty"
              modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted), multilineTextAlignment('center'), frame({ maxWidth: Infinity }), padding({ top: 12 })]}
            >
              {emptyLine(filter, query)}
            </Text>
          ) : (
            <VStack alignment="leading" spacing={2}>
              {people.map((p) => (
                <VStack key={p.key} alignment="leading" spacing={0}>
                  {row(p)}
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
