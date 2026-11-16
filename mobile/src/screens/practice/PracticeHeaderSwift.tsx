import { HStack, ProgressView, RNHostView, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { VocabSummary } from '../../api/vocab';
import { coveragePercent } from '../../api/vocab';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftCard, SwiftError, SwiftLoading, swiftFont } from '../../ui/swift';
import { EmptyState } from '../../ui/EmptyState';

interface Props {
  summary: VocabSummary | undefined;
  error: Error | null;
  onRetry: () => void;
  onCustom: () => void;
  onQuick: () => void;
}

/** Vocabulary stats with a linear progress bar and Custom/Quick practice (spec §6.5). */
export function PracticeHeaderSwift({ summary, error, onRetry, onCustom, onQuick }: Props) {
  const j = useJariya();
  return (
    <VStack alignment="leading" spacing={14}>
      <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>Vocabulary practice</Text>
      {summary ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={8}>
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>
              {copy.vocabStatsLine(summary.mastered, summary.learning, summary.remaining)}
            </Text>
            <ProgressView
              value={summary.total > 0 ? summary.mastered / summary.total : 0}
              modifiers={[
                progressViewStyle('linear'),
                tint(j.accent),
                accessibilityLabel(copy.vocabCoverageCaption),
                accessibilityValue(`${summary.mastered} of ${summary.total}`),
              ]}
            />
            <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.ink)]}>
              {`${coveragePercent(summary)} · ${copy.vocabCoverageCaption}`}
            </Text>
          </VStack>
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
