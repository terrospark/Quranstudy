import { router } from '../../navigation/router';
import { Button } from '@expo/ui/swift-ui';
import { accessibilityLabel } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { litText } from '../../features/lessons/learnText';
import { LearnStagesSwift } from '../../features/lessons/swift/LearnPathListSwift';
import { useLearnPath } from '../../features/lessons/useLearnPath';
import { haptics } from '../../haptics';
import { SwiftScreen } from '../../ui/swift';

/** The whole course as a pushed SwiftUI screen: every stage and lesson, the next one leading its stage. */
export function LearnPathSwift() {
  const view = useLearnPath();
  return (
    <SwiftScreen
      title={litText.wholePath}
      column="narrow"
      pushed
      testID="learn-path-swift"
      onRefresh={async () => {
        haptics.refresh();
        view.retry();
      }}
      leading={
        <Button
          label={copy.readerBack}
          systemImage="chevron.backward"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/learn'))}
          modifiers={[accessibilityLabel(copy.readerBack)]}
        />
      }
    >
      <LearnStagesSwift view={view} />
    </SwiftScreen>
  );
}
