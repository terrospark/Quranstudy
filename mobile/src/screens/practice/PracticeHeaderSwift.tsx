import { RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { VocabSummary } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';
import { EmptyState } from '../../ui/EmptyState';
import { useLayout } from '../../ui/primitives/useLayout';

interface Props {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
}

/** The vocabulary heading and a start-here note for a new Learner. The word count lives on the Words card. */
export function PracticeHeaderSwift({ summary, error, onRetry }: Props) {
  const j = useJariya();
  const { columnWidth } = useLayout();
  return (
    <VStack alignment="leading" spacing={14}>
      <Text modifiers={[swiftFont('uiSemiBold', 20), foregroundStyle(j.ink)]}>Vocabulary practice</Text>
      {summary ? null : error ? (
        <SwiftError error={error} onRetry={onRetry} />
      ) : (
        <SwiftLoading label="Loading" />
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
