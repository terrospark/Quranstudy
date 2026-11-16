import { Gauge, HStack, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { VocabSummary } from '../../api/vocab';
import { coveragePercent } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, SwiftLoading, ringModifiers, swiftFont } from '../../ui/swift';
import { EmptyState } from '../../ui/EmptyState';

interface Props {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onCustom: () => void;
  onQuick: () => void;
}

/** The vocabulary gauge, the stats line, and Custom/Quick practice (spec §6.5). */
export function PracticeHeaderSwift({ summary, error, onRetry, onCustom, onQuick }: Props) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={14}>
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>Vocabulary practice</Text>
      {summary ? (
        <SwiftCard>
          <HStack spacing={16} alignment="center">
            <Gauge
              value={summary.mastered}
              min={0}
              max={Math.max(summary.total, 1)}
              modifiers={ringModifiers(96, j.tealGraphic, `${coveragePercent(summary)}, ${copy.vocabCoverageCaption}`)}
              currentValueLabel={<Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{coveragePercent(summary)}</Text>}
            />
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.vocabStatsLine(summary.mastered, summary.learning, summary.remaining)}</Text>
          </HStack>
        </SwiftCard>
      ) : error ? (
        <SwiftError error={error} onRetry={onRetry} />
      ) : (
        <SwiftLoading label="Loading" />
      )}
      {summary && summary.mastered + summary.learning === 0 ? (
        <RNHostView matchContents>
          <View style={{ width: '100%' }}>
            <EmptyState
              title={copy.practiceEmptyTitle}
              message={copy.practiceEmptyMessage}
              actionLabel={copy.openReader}
              onAction={() => router.push('/read')}
            />
          </View>
        </RNHostView>
      ) : null}
      <HStack spacing={12}>
        <SwiftButton label={copy.customPractice} variant="outlined" fill={false} onPress={onCustom} />
        <SwiftButton label={copy.quickPractice} variant="filled" fill={false} onPress={onQuick} />
      </HStack>
    </VStack>
  );
}
