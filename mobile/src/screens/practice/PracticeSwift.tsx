import { router } from 'expo-router';
import { Text } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftCard, SwiftError, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { NextUpCard } from './NextUpCard';
import { PracticeHeaderSwift } from './PracticeHeaderSwift';
import { PracticeListSwift } from './PracticeListSwift';

/**
 * The Practice tab as a SwiftUI screen: vocabulary stats, one due-aware "Next up" action, the Word
 * path and the rest of the practice list. Memorize lives on its own screen (/memorize).
 */
export function PracticeSwift() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const vocab = useVocabSummary(learnerId);

  const refresh = async () => {
    haptics.refresh();
    await Promise.allSettled(learnerId ? [vocab.refetch()] : [me.refetch()]);
  };
  const trailing = <ProfileToolbarButton />;

  if (!me.data && me.error) {
    return (
      <SwiftScreen title="Practice" column="narrow" trailing={trailing} onRefresh={refresh} testID="practice-swift">
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      </SwiftScreen>
    );
  }
  if (me.data && !learnerId) {
    return (
      <SwiftScreen title="Practice" column="narrow" trailing={trailing} onRefresh={refresh} testID="practice-swift">
        <SwiftCard>
          <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>Add a profile in Family to track memorization.</Text>
        </SwiftCard>
      </SwiftScreen>
    );
  }

  return (
    <SwiftScreen title="Practice" column="narrow" trailing={trailing} onRefresh={refresh} testID="practice-swift">
      <PracticeHeaderSwift summary={vocab.data} error={vocab.error} onRetry={() => void vocab.refetch()} />
      {vocab.data && vocab.data.total > 0 && vocab.data.mastered + vocab.data.learning > 0 ? (
        <NextUpCard
          due={vocab.data.due}
          onReview={() => router.push('/practice/length?mode=review')}
          onWordPath={() => router.push('/practice/word-path')}
        />
      ) : null}
      <PracticeListSwift
        summary={vocab.data}
        onWords={() => router.push('/practice/words')}
        onAudio={() => router.push('/practice/length?mode=audio')}
        onQuick={() => router.push('/practice/length?mode=meaning')}
        onWordsBySurah={() => router.push('/practice/surah')}
        onWordPath={() => router.push('/practice/word-path')}
        onMemorize={() => router.push('/memorize')}
      />
    </SwiftScreen>
  );
}
