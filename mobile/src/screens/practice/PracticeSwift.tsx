import { router } from 'expo-router';
import { Picker, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, foregroundStyle, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { useVocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { GrammarHomeSwift } from '../../features/grammar/swift/GrammarHomeSwift';
import { haptics } from '../../haptics';
import { usePracticeSide, type PracticeSide } from '../../state/practiceSide';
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
  const side = usePracticeSide((s) => s.side);
  const setSide = usePracticeSide((s) => s.setSide);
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
      <Picker
        label={copy.practiceSideLabel}
        selection={side}
        onSelectionChange={(v) => {
          void haptics.select();
          setSide(v as PracticeSide);
        }}
        modifiers={[pickerStyle('segmented'), accessibilityLabel(copy.practiceSideLabel)]}
      >
        <Text modifiers={[tag('words'), swiftFont('uiMedium', 14)]}>{copy.practiceWords}</Text>
        <Text modifiers={[tag('grammar'), swiftFont('uiMedium', 14)]}>{copy.practiceGrammar}</Text>
      </Picker>
      {side === 'grammar' ? (
        <GrammarHomeSwift />
      ) : (
        <PracticeListSwift
          summary={vocab.data}
          onWords={() => router.push('/practice/words')}
          onAudio={() => router.push('/practice/length?mode=audio')}
          onQuick={() => router.push('/practice/length?mode=meaning')}
          onWordsBySurah={() => router.push('/practice/surah')}
          onWordPath={() => router.push('/practice/word-path')}
          onMemorize={() => router.push('/memorize')}
        />
      )}
    </SwiftScreen>
  );
}
