import { copy } from '../../copy';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { router } from '../../navigation/router';
import { Button, Host, NavigationStack, ScrollView, Spacer, Text, Toolbar, ToolbarItem, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  buttonBorderShape,
  background,
  buttonStyle,
  foregroundStyle,
  frame,
  navigationBarTitleDisplayMode,
  navigationTitle,
  padding,
  refreshable,
  scrollContentBackground,
  scrollEdgeEffectStyle,
} from '@expo/ui/swift-ui/modifiers';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ShapeStyle } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useSettingsClosed } from '../../state/childPhone';
import { useJariya } from '../../theme/theme';
import { liquidGlassAvailable } from '../native/liquidGlass';
import { useTabContentInset } from '../NowPlaying';
import { useColumns } from '../primitives/columns';
import { useLayout } from '../primitives/useLayout';
import { settingsHref } from '../settingsHref';
import { swiftFont } from './type';

type Props = {
  title: string;
  /** Trailing toolbar content, e.g. the profile button. */
  trailing?: ReactNode;
  /** Leading toolbar content, e.g. a Back button on a screen pushed above the tabs. */
  leading?: ReactNode;
  onRefresh?: () => Promise<void>;
  /** The page fill behind the content (a colour or gradient, edge to edge); the paper colour by default. */
  wash?: ShapeStyle;
  /**
   * 'narrow' centres a 608 pt column on a tablet (Settings, Memorize); 'wide' fills the width;
   * 'columns' centres one column or two, for content in `SwiftTwoStacks`.
   */
  column?: 'wide' | 'narrow' | 'columns';
  /** 'inline' keeps the title in the bar, for a page whose own heading is the large one (Today). */
  titleSize?: 'large' | 'inline';
  /** Pushed above the tabs (Settings, /hifz): there is no tab bar or pill to clear. */
  pushed?: boolean;
  testID?: string;
  children: ReactNode;
};

/**
 * One SwiftUI host per tab screen (spec §4.6): a navigation stack with the native large title and
 * toolbar over a scroll view of content, with room at the bottom for the tab bar and the pill.
 */
export function SwiftScreen({ title, trailing, leading, onRefresh, wash, column = 'wide', titleSize = 'large', pushed = false, testID, children }: Props) {
  const j = useJariya();
  const { margin, columnWidth } = useLayout();
  const { total } = useColumns();
  const maxContent = column === 'columns' ? total : columnWidth;
  const insets = useSafeAreaInsets();
  const tabInset = useTabContentInset();
  const bottomClearance = (pushed ? 0 : tabInset) + insets.bottom + 16;
  return (
    <View style={{ flex: 1, backgroundColor: j.bg }}>
      <Host style={{ flex: 1 }} useViewportSizeMeasurement colorScheme={j.dark ? 'dark' : 'light'} seedColor={j.accent} testID={testID}>
        <NavigationStack>
          <Toolbar>
            <ScrollView
              testID="swift-scroll"
              modifiers={[
                navigationTitle(title),
                navigationBarTitleDisplayMode(titleSize),
                scrollContentBackground('hidden'),
                // iOS 26: content blurs and fades under the title and tab bars, so glass stays legible.
                scrollEdgeEffectStyle('soft', 'all'),
                // The navigation stack paints the system background; the page colour goes on top of it.
                background(wash ?? j.bg, { ignoresSafeAreaEdges: 'all' }),
                ...(onRefresh ? [refreshable(onRefresh)] : []),
              ]}
            >
              <VStack
                testID="swift-content"
                alignment="leading"
                spacing={16}
                modifiers={[
                  padding({ horizontal: margin, top: 4 }),
                  ...(column !== 'wide'
                    ? [
                        frame({ maxWidth: maxContent + 2 * margin }),
                        frame({ maxWidth: Infinity, alignment: 'center' }),
                      ]
                    : []),
                ]}
              >
                {children}
                <Spacer testID="swift-bottom-clearance" minLength={bottomClearance} />
              </VStack>
            </ScrollView>
            {trailing || leading ? (
              <Toolbar.Content>
                {leading ? <ToolbarItem placement="topBarLeading">{leading}</ToolbarItem> : null}
                {trailing ? <ToolbarItem placement="topBarTrailing">{trailing}</ToolbarItem> : null}
              </Toolbar.Content>
            ) : null}
          </Toolbar>
        </NavigationStack>
      </Host>
    </View>
  );
}

/** The profile button for a SwiftUI toolbar: the active learner's initial in a round glass button. */
export function ProfileToolbarButton() {
  const j = useJariya();
  const child = useSettingsClosed();
  const { data: me } = useMe();
  const id = useActiveLearnerId();
  const name = me?.learners.find((l) => l.id === id)?.displayName ?? '';
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <Button
      onPress={() => router.navigate(settingsHref(child))}
      modifiers={[
        buttonStyle(liquidGlassAvailable() ? 'glass' : 'bordered'),
        buttonBorderShape('circle'),
        accessibilityLabel(copy.profileAndSettings),
      ]}
    >
      <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{initial}</Text>
    </Button>
  );
}
