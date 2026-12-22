import { router } from '../../../navigation/router';
import { useEffect } from 'react';
import { View } from 'react-native';
import * as swiftUI from '@expo/ui/swift-ui';
import { HStack, Host, Image, LazyVStack, ProgressView, Rectangle, ScrollView, Spacer, Text, TextField, VStack, ZStack } from '@expo/ui/swift-ui';
import {
  accessibilityAddTraits,
  accessibilityHidden,
  accessibilityLabel,
  accessibilityValue,
  autocorrectionDisabled,
  background,
  cornerRadius,
  font,
  foregroundStyle,
  frame,
  glassEffect,
  id,
  kerning,
  clipped,
  lineLimit,
  opacity,
  padding,
  progressViewStyle,
  rotationEffect,
  scrollContentBackground,
  scrollPosition,
  scrollTargetLayout,
  strokeBorder,
  submitLabel,
  textFieldStyle,
  textInputAutocapitalization,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import type { Chapter } from '../../../api/types';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { liquidGlassAvailable } from '../../../ui/native/liquidGlass';
import { SwiftError, SwiftIconButton, SwiftLoading, swiftFont, tappable } from '../../../ui/swift';
import { PLACES, usePlaySurah, useSurahChooser, type SurahChooser } from '../surahChooser';
import { surahChooserText as text } from '../surahChooserText';
import { SURAH_NAME_FONT, surahNameGlyph } from '../surahNameGlyph';

type ScrollTarget = { set(value: string | null): void };
const nativeState = (swiftUI as { useNativeState?: <T>(initial: T) => T & ScrollTarget }).useNativeState;
/** The id of the row the list is scrolled to (iOS 17 and later); null where native state is not there. */
const useScrollTarget: () => ScrollTarget | null =
  typeof nativeState === 'function' ? () => nativeState<string | null>(null) as unknown as ScrollTarget : () => null;

const rowId = (chapter: number) => `surah-${chapter}`;
const oneLine = [lineLimit(1)];

/** The surah's number inside an eight-point star: two squares, one turned 45 degrees. */
function StarBadge({ n }: { n: number }) {
  const j = useJariya();
  const square = [frame({ width: 24, height: 24 }), foregroundStyle('transparent'), strokeBorder({ content: j.gold, style: { lineWidth: 1.4 }, shape: 'roundedRectangle', cornerRadius: 3 })];
  return (
    <ZStack modifiers={[frame({ width: 38, height: 38 })]}>
      <Rectangle modifiers={square} />
      <Rectangle modifiers={[...square, rotationEffect(45)]} />
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.accent), ...oneLine]}>{String(n)}</Text>
    </ZStack>
  );
}

/** The surah's name in calligraphy, hidden from VoiceOver: the row's label already names the surah. */
function Glyph({ id, size }: { id: number; size: number }) {
  const j = useJariya();
  return <Text modifiers={[font({ family: SURAH_NAME_FONT, size }), foregroundStyle(j.ink), accessibilityHidden(true), ...oneLine]}>{surahNameGlyph(id)}</Text>;
}

function Names({ title, sub, titleSize = 16 }: { title: string; sub: string; titleSize?: number }) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={0}>
      <Text modifiers={[swiftFont('uiSemiBold', titleSize), foregroundStyle(j.ink), ...oneLine]}>{title}</Text>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted), ...oneLine]}>{sub}</Text>
    </VStack>
  );
}

function SurahRow({ c, current, picked, onPick }: { c: Chapter; current: boolean; picked: boolean; onPick: (id: number) => void }) {
  const j = useJariya();
  return (
    <HStack
      spacing={12}
      alignment="center"
      modifiers={[
        padding({ vertical: 8, horizontal: 10 }),
        frame({ minHeight: 64, maxWidth: Infinity, alignment: 'leading' }),
        background(current ? j.tintFill : 'transparent'),
        cornerRadius(16),
        ...(picked ? [strokeBorder({ content: j.accent, style: { lineWidth: 2 }, shape: 'roundedRectangle', cornerRadius: 16 })] : []),
        id(rowId(c.id)),
        ...tappable(text.rowLabel(c.id, c.nameSimple, c.translatedName, c.versesCount, c.firstPage, current), () => onPick(c.id)),
        ...(picked ? [accessibilityAddTraits(['isSelected'])] : []),
      ]}
    >
      <StarBadge n={c.id} />
      <Names title={c.nameSimple} sub={text.rowSub(c.translatedName, c.versesCount)} />
      <Spacer />
      <Glyph id={c.id} size={30} />
    </HStack>
  );
}

/** A 44 pt pill, filled or outlined, as the board's card and bar actions. */
function Action({ label, filled, icon, wide, minWidth, disabled, onPress }: { label: string; filled?: boolean; icon?: string; wide?: boolean; minWidth?: number; disabled?: boolean; onPress: () => void }) {
  const j = useJariya();
  const ink = filled ? j.buttonInk : j.ink;
  return (
    <HStack
      spacing={6}
      alignment="center"
      modifiers={[
        padding({ horizontal: 14 }),
        frame({ minWidth, maxWidth: wide ? Infinity : undefined, minHeight: 44, maxHeight: 44 }),
        ...(filled ? [background(j.buttonFill), cornerRadius(22)] : [strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'capsule' })]),
        ...(disabled ? [opacity(0.5), accessibilityLabel(label)] : tappable(label, onPress)),
      ]}
    >
      {icon ? <Image systemName={icon as never} size={12} color={ink} /> : null}
      <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(ink), ...oneLine]}>{label}</Text>
    </HStack>
  );
}

function NowReading({ w, now }: { w: SurahChooser; now: Chapter }) {
  const j = useJariya();
  const play = usePlaySurah(now.id);
  return (
    <VStack
      testID="now-reading"
      alignment="leading"
      spacing={0}
      modifiers={[
        padding({ top: 12, bottom: 12, leading: 14, trailing: 12 }),
        background(j.surface),
        cornerRadius(20),
        strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 20 }),
      ]}
    >
      <HStack spacing={12} alignment="center">
        <VStack alignment="leading" spacing={0}>
          <Text modifiers={[swiftFont('uiSemiBold', 12), kerning(0.6), foregroundStyle(j.accent)]}>{text.nowReading}</Text>
          <Names title={now.nameSimple} sub={text.nowSub(w.nowAyah, now.versesCount, now.translatedName)} titleSize={18} />
        </VStack>
        <Spacer />
        <Glyph id={now.id} size={36} />
      </HStack>
      <ProgressView
        testID="now-reading-progress"
        value={Math.max(w.nowProgress, 0.02)}
        modifiers={[progressViewStyle('linear'), tint(j.accent), padding({ top: 10 }), accessibilityLabel(text.progress), accessibilityValue(`${Math.round(w.nowProgress * 100)}%`)]}
      />
      <HStack spacing={8} modifiers={[padding({ top: 12 })]}>
        <Action label={text.play} filled wide icon="play.fill" disabled={play.disabled} onPress={play.play} />
        <Action label={text.about} wide onPress={w.about} />
      </HStack>
    </VStack>
  );
}

/**
 * The reader's "Surahs" chooser in SwiftUI: search, where-revealed filter and a juz strip over the
 * 114 surahs. A row picks a surah; the bar at the bottom opens it in the reader behind the sheet.
 */
export function MapSheetSwift() {
  const j = useJariya();
  const w = useSurahChooser();
  const target = useScrollTarget();
  const { jump } = w;
  useEffect(() => {
    if (jump) target?.set(rowId(jump.target));
    // `target` is one native object for the life of the sheet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jump]);
  const glass = liquidGlassAvailable();

  return (
    <View style={{ flex: 1, backgroundColor: j.card }}>
      <Host style={{ flex: 1 }} useViewportSizeMeasurement colorScheme={j.dark ? 'dark' : 'light'} seedColor={j.accent} testID="map-sheet-swift">
        <ZStack alignment="bottom" modifiers={[background(j.card, { ignoresSafeAreaEdges: 'all' })]}>
          <VStack alignment="leading" spacing={10} modifiers={[frame({ maxWidth: Infinity, maxHeight: Infinity, alignment: 'topLeading' })]}>
            <HStack spacing={8} alignment="center" modifiers={[padding({ top: 16, leading: 14, trailing: 14 })]}>
              <VStack alignment="leading" spacing={0}>
                <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>{text.title}</Text>
                <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{w.countText}</Text>
              </VStack>
              <Spacer />
              <SwiftIconButton systemImage="xmark" label={text.close} hitArea onPress={() => router.back()} />
            </HStack>

            <HStack
              spacing={8}
              alignment="center"
              modifiers={[
                padding({ horizontal: 12 }),
                frame({ minHeight: 44 }),
                background(j.surface),
                cornerRadius(14),
                strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 14 }),
                padding({ horizontal: 14 }),
              ]}
            >
              <Image systemName="magnifyingglass" size={16} color={j.muted} />
              {/* Remounted when the search is cleared from outside the field, so it empties too. */}
              <TextField
                key={w.clears}
                testID="surah-search"
                placeholder={text.searchPlaceholder}
                onTextChange={w.setQuery}
                modifiers={[
                  textFieldStyle('plain'),
                  swiftFont('ui', 16),
                  autocorrectionDisabled(),
                  textInputAutocapitalization('never'),
                  submitLabel('search'),
                  accessibilityLabel(text.searchLabel),
                ]}
              />
            </HStack>

            <HStack
              testID="surah-places"
              spacing={2}
              modifiers={[
                padding({ horizontal: 3 }),
                strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'capsule' }),
                padding({ horizontal: 14 }),
                accessibilityLabel(text.placeGroup),
              ]}
            >
              {PLACES.map((p) => {
                const on = p.value === w.place;
                return (
                  <HStack
                    key={p.value}
                    alignment="center"
                    modifiers={[
                      frame({ maxWidth: Infinity, minHeight: 38, maxHeight: 38 }),
                      background(on ? j.buttonFill : 'transparent'),
                      cornerRadius(19),
                      // The pill is 38 pt; the padding makes what is tapped 44 pt.
                      padding({ vertical: 3 }),
                      ...tappable(p.label, () => w.setPlace(p.value)),
                      ...(on ? [accessibilityAddTraits(['isSelected'])] : []),
                    ]}
                  >
                    <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(on ? j.buttonInk : j.muted), ...oneLine]}>{p.label}</Text>
                  </HStack>
                );
              })}
            </HStack>

            <HStack spacing={8} alignment="center" modifiers={[padding({ leading: 18 })]}>
              <Text modifiers={[swiftFont('uiSemiBold', 12), kerning(0.6), foregroundStyle(j.muted)]}>{text.juz}</Text>
              {/* A horizontal ScrollView takes every height it is offered and draws its circles outside its
                  slot (over the title) unless its height is fixed. */}
              <ScrollView axes="horizontal" showsIndicators={false} modifiers={[frame({ height: 48 }), clipped(), accessibilityLabel(text.juzGroup)]}>
                <HStack testID="surah-juz-strip" spacing={6} modifiers={[padding({ trailing: 14 })]}>
                  {w.juzNumbers.map((n) => {
                    const on = n === w.juz;
                    return (
                      <ZStack
                        key={n}
                        modifiers={[
                          frame({ width: 44, height: 44 }),
                          background(on ? j.buttonFill : 'transparent'),
                          cornerRadius(22),
                          strokeBorder({ content: on ? j.buttonFill : j.cardBorder, style: { lineWidth: 1 }, shape: 'circle' }),
                          ...tappable(text.juzJump(n), () => w.jumpToJuz(n)),
                          ...(on ? [accessibilityAddTraits(['isSelected'])] : []),
                        ]}
                      >
                        <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(on ? j.buttonInk : j.ink), ...oneLine]}>{String(n)}</Text>
                      </ZStack>
                    );
                  })}
                </HStack>
              </ScrollView>
            </HStack>

            <ScrollView
              testID="surah-chooser-list"
              modifiers={[
                scrollContentBackground('hidden'),
                frame({ maxWidth: Infinity, maxHeight: Infinity }),
                ...(target ? [scrollPosition(target as never, { anchor: 'top' })] : []),
              ]}
            >
              <VStack alignment="leading" spacing={8} modifiers={[padding({ top: 0, bottom: 110, horizontal: 12 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
                {w.chapters.error ? <SwiftError error={w.chapters.error} message={copy.errorSurah} onRetry={() => void w.chapters.refetch()} /> : null}
                {!w.chapters.error && !w.chapters.data ? <SwiftLoading label={copy.readLoading} /> : null}
                {w.now ? <NowReading w={w} now={w.now} /> : null}
                {w.chapters.data && w.list.length === 0 ? (
                  <VStack alignment="center" spacing={0} modifiers={[padding({ vertical: 36, horizontal: 20 }), frame({ maxWidth: Infinity })]}>
                    <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>{text.emptyTitle}</Text>
                    <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.muted), padding({ top: 4, bottom: 14 })]}>{text.emptyBody}</Text>
                    <Action label={text.clear} onPress={w.clear} />
                  </VStack>
                ) : null}
                <LazyVStack alignment="leading" spacing={0} modifiers={[scrollTargetLayout()]}>
                  <LazyVStack.ForEach data={w.list} keyExtractor={(c) => String(c.id)}>
                    {({ item }) => <SurahRow c={item} current={item.id === w.current} picked={item.id === w.picked} onPick={w.pick} />}
                  </LazyVStack.ForEach>
                </LazyVStack>
              </VStack>
            </ScrollView>
          </VStack>

          {w.pickedSurah ? (
            <HStack
              testID="surah-open-bar"
              spacing={10}
              alignment="center"
              modifiers={[
                padding({ top: 10, bottom: 10, leading: 16, trailing: 10 }),
                ...(glass
                  ? [glassEffect({ glass: { variant: 'regular' }, shape: 'roundedRectangle', cornerRadius: 26 })]
                  : [background(j.surface), cornerRadius(26), strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'roundedRectangle', cornerRadius: 26 })]),
                padding({ horizontal: 12, bottom: 24 }),
              ]}
            >
              <Names title={w.pickedSurah.nameSimple} sub={w.pickedSub} />
              <Spacer />
              <Action label={text.open} filled minWidth={96} onPress={w.openPicked} />
            </HStack>
          ) : null}
        </ZStack>
      </Host>
    </View>
  );
}
