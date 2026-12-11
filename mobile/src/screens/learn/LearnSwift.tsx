import { Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useTeacherFeed } from '../../api/teacher';
import { copy } from '../../copy';
import { TeacherFeedSwift } from '../../features/teacher/swift/TeacherFeedSwift';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { useStartupMark } from '../../ui/startupTiming';

/** The Learn tab as a SwiftUI screen: unified Classical Arabic Teacher Engine feed (ADR 0008). */
export function LearnSwift() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const feed = useTeacherFeed(learnerId);
  useStartupMark('Learn: teacher feed ready', Boolean(feed.data));

  const refresh = async () => {
    haptics.refresh();
    await Promise.allSettled(learnerId ? [feed.refetch()] : [me.refetch()]);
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
      <TeacherFeedSwift learnerId={learnerId} />
    </SwiftScreen>
  );
}
