import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { useVocabSummary } from '../../api/vocab';
import { LadderHome } from '../../features/grammar/ladder/LadderHome';
import { FatihahCard } from '../../features/fatihah/FatihahCard';
import { HeardInSalah } from '../../features/fatihah/HeardInSalah';
import { LearnDoors } from '../../features/lessons/LearnPathList';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';

/**
 * The Learn tab, on every platform, each thing once (ADR 0032): today's step, the doors to Review
 * and Words, the Arabic Ladder in one short card, Al-Fātiḥah in another, and on some days one
 * question about the salah. The tall pages are a tap away.
 */
export function LearnNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const due = useVocabSummary(learnerId).data?.due ?? 0;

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
        <LadderHome
          doors={
            <View style={styles.doors}>
              <LearnDoors dueCount={due} topicCount={null} />
            </View>
          }
        />
        <FatihahCard learnerId={learnerId} />
        {learnerId ? <HeardInSalah key={`heard-${learnerId}`} learnerId={learnerId} /> : null}
      </View>
    </LargeTitle>
  );
}

/** The Learn tab without an account (ADR 0029): the whole ladder, kept on this phone, and the page of Al-Fātiḥah. */
export function LearnGuest() {
  const contentInset = useTabContentInset();
  return (
    <LargeTitle title={copy.tabLearn} bottomInset={contentInset}>
      <View style={styles.stack} testID="learn-guest">
        <LadderHome />
        <FatihahCard learnerId={null} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  // The doors keep their own side margins, and LadderHome has already added the same.
  doors: { marginHorizontal: -20 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
