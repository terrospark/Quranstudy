import { router } from 'expo-router';
import { HStack, ProgressView, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { targetLabel, useHifzDue, useTarget } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { QuranSky } from '../../features/memorize/QuranSky';
import { openTarget, targetLine } from '../../features/memorize/TargetCard';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { SwiftButton, SwiftCard, SwiftError, SwiftIconButton, SwiftLoading, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';

function Stat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  const j = useJariya();
  return (
    <SwiftCard label={copy.tileAyat(label, value)}>
      <Text modifiers={[swiftFont('display', 26), foregroundStyle(accent ? j.accent : j.ink)]}>{String(value)}</Text>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{label}</Text>
    </SwiftCard>
  );
}

/** "Your memorizing" as SwiftUI: target, counts, the star sky and the review button. Each source fails on its own. */
export function MemorizeSwift({ showBack = false }: { showBack?: boolean } = {}) {
  const j = useJariya();
  const { columnWidth } = useLayout();
  const ready = useFirstFocus();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  const target = useTarget(learnerId);
  const chapters = useChapters();
  const skySize = Math.max(240, columnWidth - 40);

  const refresh = async () => {
    haptics.refresh();
    await Promise.allSettled(learnerId ? [summary.refetch(), due.refetch(), target.refetch()] : [me.refetch()]);
  };
  const leading = showBack ? (
    <SwiftIconButton
      hitArea
      systemImage="chevron.left"
      label={copy.readerBack}
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/memorize'))}
    />
  ) : undefined;
  const trailing = <ProfileToolbarButton />;
  const frame = { title: copy.yourMemorizing, column: 'narrow' as const, pushed: showBack, leading, trailing, onRefresh: refresh, testID: 'memorize-swift' };

  if (!me.data && me.error) {
    return (
      <SwiftScreen {...frame}>
        <SwiftError error={me.error} onRetry={() => void me.refetch()} />
      </SwiftScreen>
    );
  }
  if (me.data && !learnerId) {
    return (
      <SwiftScreen {...frame}>
        <SwiftCard>
          <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.learnAddProfile}</Text>
        </SwiftCard>
      </SwiftScreen>
    );
  }

  const n = due.data?.length ?? 0;
  const names = chapters.data ?? [];
  return (
    <SwiftScreen {...frame}>
      <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>{copy.memorizeRowSubtitle}</Text>

      {target.error ? (
        <SwiftError error={target.error} message={copy.errorMemorize} onRetry={() => void target.refetch()} />
      ) : !target.data ? (
        <SwiftLoading label={copy.grammarLoading} />
      ) : target.data.target && target.data.progress ? (
        <SwiftCard testID="target-card">
          <VStack alignment="leading" spacing={8}>
            <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>{copy.targetLabelTitle}</Text>
            <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.ink)]}>{targetLine(target.data.target, target.data.progress, names)}</Text>
            <ProgressView
              value={target.data.progress.total > 0 ? Math.min(1, target.data.progress.memorized / target.data.progress.total) : 0}
              modifiers={[
                progressViewStyle('linear'),
                tint(j.accent),
                accessibilityLabel(copy.targetProgress(targetLabel(target.data.target, names))),
                accessibilityValue(copy.ofAyat(target.data.progress.memorized, target.data.progress.total)),
              ]}
            />
          </VStack>
        </SwiftCard>
      ) : (
        <SwiftCard onPress={() => openTarget(learnerId)} label={copy.setTarget}>
          <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.setTarget}</Text>
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.setTargetBody}</Text>
        </SwiftCard>
      )}

      {summary.data ? (
        <HStack spacing={12} alignment="top">
          <Stat value={summary.data.memorized} label={copy.journeyMemorized} />
          <Stat value={summary.data.learning} label={copy.journeyLearning} accent />
        </HStack>
      ) : summary.error ? (
        <SwiftError error={summary.error} message={copy.errorMemorize} onRetry={() => void summary.refetch()} />
      ) : (
        <SwiftLoading label={copy.grammarLoading} />
      )}

      <SwiftCard>
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.skyCaption}</Text>
        {ready ? (
          <RNHostView matchContents>
            <View style={{ width: skySize, height: skySize }}>
              <QuranSky
                summary={summary.data}
                chapters={chapters.data}
                onSelect={(c) => {
                  void haptics.select();
                  router.push(`/memorize/surah/${c}`);
                }}
              />
            </View>
          </RNHostView>
        ) : (
          <Spacer minLength={skySize} />
        )}
      </SwiftCard>

      {due.error ? (
        <SwiftError error={due.error} message={copy.errorReview} onRetry={() => void due.refetch()} />
      ) : !due.data ? (
        <SwiftLoading label={copy.grammarLoading} />
      ) : n > 0 ? (
        <SwiftButton label={copy.startReviewDue(n)} onPress={() => router.push('/review')} />
      ) : null}
    </SwiftScreen>
  );
}
