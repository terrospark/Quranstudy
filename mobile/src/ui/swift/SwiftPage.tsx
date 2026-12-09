import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Host, HStack, ScrollView, Spacer, VStack } from '@expo/ui/swift-ui';
import { background, frame, padding, scrollContentBackground, scrollEdgeEffectStyle } from '@expo/ui/swift-ui/modifiers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../primitives/useLayout';

type Props = {
  /** Left of the top row, e.g. a back button. */
  leading?: ReactNode;
  /** The middle of the top row, e.g. a title or "3 of 10". */
  middle?: ReactNode;
  /** Right of the top row. */
  trailing?: ReactNode;
  /** A bar pinned under the body, e.g. a primary button. It does not scroll. */
  footer?: ReactNode;
  /** 'narrow' centres a 608 pt column on a tablet (Practice); 'wide' fills the width. */
  column?: 'wide' | 'narrow';
  /** False draws the body without a scroll view, for a screen whose content is its own list. */
  scroll?: boolean;
  /** Each new value gives the body a fresh scroll view, so it opens at the top (a new question). */
  scrollKey?: string | number;
  testID?: string;
  children: ReactNode;
};

/** A top-row slot is this wide at least, so the middle stays centred whatever the sides hold. */
const SLOT = 64;

/**
 * One SwiftUI host for a pushed or full-screen route with no tab bar and no large title (spec
 * `2026-11-13-practice-swiftui-design.md` §2): a top row built by hand, a scrolling body, and an
 * optional pinned footer. The React Native wrapper insets the host by the status bar and the home
 * indicator, so the SwiftUI side adds no safe-area padding of its own.
 */
export function SwiftPage({ leading, middle, trailing, footer, column = 'narrow', scroll = true, scrollKey, testID, children }: Props) {
  const j = useJariya();
  const { margin, columnWidth, width } = useLayout();
  const insets = useSafeAreaInsets();
  const wash = background(j.bg, { ignoresSafeAreaEdges: 'all' });
  const maxContentWidth = column === 'narrow' ? columnWidth + 2 * margin : width;
  // The body and the pinned footer share one column, so on a tablet the buttons line up with the
  // cards above them instead of running edge to edge.
  const columnFrame = [
    frame({ maxWidth: maxContentWidth }),
    ...(column === 'narrow' ? [frame({ maxWidth: Infinity, alignment: 'center' as const })] : []),
  ];
  const content = (
    <VStack
      testID="swift-page-content"
      alignment="leading"
      spacing={16}
      modifiers={[
        padding({ horizontal: margin, top: 4, bottom: 24 }),
        ...columnFrame,
      ]}
    >
      {children}
    </VStack>
  );
  return (
    <View testID="swift-page" style={[styles.page, { backgroundColor: j.bg, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Host style={styles.host} useViewportSizeMeasurement colorScheme={j.dark ? 'dark' : 'light'} seedColor={j.accent} testID={testID}>
        <VStack spacing={0} modifiers={[wash]}>
          <HStack testID="swift-page-top" spacing={8} alignment="center" modifiers={[frame({ minHeight: 52 }), padding({ horizontal: 8 })]}>
            <HStack modifiers={[frame({ minWidth: SLOT, alignment: 'leading' })]}>{leading}</HStack>
            <Spacer />
            {middle}
            <Spacer />
            <HStack modifiers={[frame({ minWidth: SLOT, alignment: 'trailing' })]}>{trailing}</HStack>
          </HStack>
          {scroll ? (
            <ScrollView key={scrollKey} testID="swift-page-scroll" modifiers={[scrollContentBackground('hidden'), scrollEdgeEffectStyle('soft', 'all'), wash]}>
              {content}
            </ScrollView>
          ) : (
            content
          )}
          {footer ? (
            <VStack testID="swift-page-footer" spacing={8} modifiers={[padding({ horizontal: margin, top: 12, bottom: 8 }), ...columnFrame]}>
              {footer}
            </VStack>
          ) : null}
        </VStack>
      </Host>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  host: { flex: 1 },
});
