import { RNHostView, type RNHostViewProps } from '@expo/ui/swift-ui';

/**
 * Hosts React Native content in a Swift page. Take the height from Yoga but the width from the
 * proposed SwiftUI layout so percentage-width children cannot make a matchContents host expand
 * beyond its page.
 */
export function SwiftRNHostView({ matchContents = { vertical: true }, ...props }: RNHostViewProps) {
  return <RNHostView {...props} matchContents={matchContents} />;
}
