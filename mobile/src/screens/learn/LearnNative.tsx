import { StyleSheet, View } from 'react-native';
import { useGrammarCatalog } from '../../api/grammar';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { useVocabSummary } from '../../api/vocab';
import { FatihahLearn } from '../../features/fatihah/FatihahLearn';
import { LearnDoors } from '../../features/lessons/LearnPathList';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';

/**
 * The Learn tab, on every platform: Al-Fātiḥah dyed into its page ayah by ayah with the Malam
 * (ADR 0010), then Review and the doors to word and grammar practice.
 */
export function LearnNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const due = useVocabSummary(learnerId).data?.due ?? 0;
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
        {learnerId ? <FatihahLearn key={learnerId} learnerId={learnerId} /> : null}
        <LearnDoors dueCount={due} topicCount={topics} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
