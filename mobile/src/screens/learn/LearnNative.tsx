import { StyleSheet, View } from 'react-native';
import { useGrammarCatalog } from '../../api/grammar';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { LearnPathList } from '../../features/lessons/LearnPathList';
import { useLearnPath } from '../../features/lessons/useLearnPath';
import { TeacherFeed } from '../../features/teacher/TeacherFeed';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';

/** The Learn tab off iOS: the whole lesson path, with Words and Grammar one tap away. */
export function LearnNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const view = useLearnPath();
  const topics = useGrammarCatalog().data?.topics.length ?? null;

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>{copy.learnAddProfile}</Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
      <View style={styles.stack}>
        <LearnPathList view={view} topicCount={topics} />
        <TeacherFeed learnerId={learnerId} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
