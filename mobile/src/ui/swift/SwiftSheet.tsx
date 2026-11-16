import type { ReactNode } from 'react';
import { View } from 'react-native';
import { Host, ScrollView, VStack } from '@expo/ui/swift-ui';
import { background, frame, padding, scrollContentBackground } from '@expo/ui/swift-ui/modifiers';
import { useJariya } from '../../theme/theme';

type Props = { testID?: string; children: ReactNode };

/**
 * One SwiftUI host for a sheet's whole content: a scroll view over a padded stack, painted with
 * the raised paper colour. No header row: the system sheet draws the drag handle and handles dismissal.
 */
export function SwiftSheet({ testID, children }: Props) {
  const j = useJariya();
  return (
    <View style={{ flex: 1, backgroundColor: j.card }}>
      <Host style={{ flex: 1 }} useViewportSizeMeasurement colorScheme={j.dark ? 'dark' : 'light'} seedColor={j.accent} testID={testID}>
        <ScrollView
          testID="swift-sheet-scroll"
          modifiers={[scrollContentBackground('hidden'), background(j.card, { ignoresSafeAreaEdges: 'all' })]}
        >
          <VStack alignment="leading" spacing={16} modifiers={[padding({ all: 24 }), frame({ maxWidth: Infinity, alignment: 'leading' })]}>
            {children}
          </VStack>
        </ScrollView>
      </Host>
    </View>
  );
}
