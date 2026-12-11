import { Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useGrammarCatalog } from '../../api/grammar';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { LearnPathListSwift } from '../../features/lessons/swift/LearnPathListSwift';
import { useLearnPath } from '../../features/lessons/useLearnPath';
import { TeacherFeedSwift } from '../../features/teacher/swift/TeacherFeedSwift';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { useStartupMark } from '../../ui/startupTiming';

/** The Learn tab as a SwiftUI screen: the whole lesson path, with Words and Grammar one tap away. */
export function LearnSwift() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);
  const view = useLearnPath();
  const topics = useGrammarCatalog().data?.topics.length ?? null;
  useStartupMark('Learn: lesson path ready', view.status === 'ready');

  const refresh = async () => {
    haptics.refresh();
    view.retry();
    await Promise.allSettled(learnerId ? [vocab.refetch()] : [me.refetch()]);
  };
  const trailing = <ProfileToolbarButton />;

  if (!me.data && me.error) {
    return (
      <SwiftScreen title={copy.tabLearn} column="narrow" trailing={trailing} onRefresh={refresh} testID="learn-swift">
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      </SwiftScreen>
    );
  }
  if (me.data && !learnerId) {
    return (
      <SwiftScreen title={copy.tabLearn} column="narrow" trailing={trailing} onRefresh={refresh} testID="learn-swift">
        <SwiftCard>
          <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.learnAddProfile}</Text>
        </SwiftCard>
      </SwiftScreen>
    );
  }

  return (
    <SwiftScreen title={copy.tabLearn} column="narrow" trailing={trailing} onRefresh={refresh} testID="learn-swift">
      <LearnPathListSwift view={view} topicCount={topics} />
      <TeacherFeedSwift learnerId={learnerId} />
    </SwiftScreen>
  );
}
