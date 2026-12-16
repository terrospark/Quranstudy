import { RNHostView, VStack } from '@expo/ui/swift-ui';
import { View } from 'react-native';
import { router } from '../../navigation/router';
import type { VocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { SwiftError, SwiftLoading } from '../../ui/swift';
import { EmptyState } from '../../ui/EmptyState';
import { useLayout } from '../../ui/primitives/useLayout';

interface Props {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
}

/** Loading, failure, or a start-here note for a new Learner. The word count lives on the Words card. */
export function PracticeHeaderSwift({ summary, error, onRetry }: Props) {
  const { columnWidth } = useLayout();
  return (
    <VStack alignment="leading" spacing={14}>
      {summary ? null : error ? (
        <SwiftError error={error} onRetry={onRetry} />
      ) : (
        <SwiftLoading label={copy.grammarLoading} />
      )}
      {summary && summary.mastered + summary.learning === 0 ? (
        <RNHostView matchContents>
          <View style={{ width: columnWidth }}>
            <EmptyState
              title={copy.practiceEmptyTitle}
              message={copy.practiceEmptyMessage}
              actionLabel={copy.openReader}
              onAction={() => router.push('/read')}
            />
          </View>
        </RNHostView>
      ) : null}
    </VStack>
  );
}
