import { router } from 'expo-router';
import { HStack, ProgressView, RNHostView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, progressViewStyle, tint } from '@expo/ui/swift-ui/modifiers';
import { View } from 'react-native';
import { targetLabel, useHifzDue, useTarget } from '../../api/hifz';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../api/queries';
import { TOTAL_AYAT } from '../../api/types';
import { useVocabSummary } from '../../api/vocab';
import { QuranSky } from '../../features/memorize/QuranSky';
import { targetLine } from '../../features/memorize/TargetCard';
import { haptics } from '../../haptics';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { SwiftButton, SwiftCard, SwiftError, SwiftLoading, SwiftScreen, ProfileToolbarButton, swiftFont } from '../../ui/swift';
import { useFirstFocus } from '../../ui/useFirstFocus';
import { PracticeHeaderSwift } from './PracticeHeaderSwift';
import { PracticeListSwift } from './PracticeListSwift';

function Stat({ value, label, accent }: { value: number; label: string; accent?: boolean }) {
  const j = useJariya();
  return (
    <SwiftCard label={`${label}: ${value} ayat`}>
      <Text modifiers={[swiftFont('display', 26), foregroundStyle(accent ? j.accent : j.ink)]}>{String(value)}</Text>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{label}</Text>
    </SwiftCard>
  );
}

/**
 * The Practice tab as a SwiftUI screen (spec §6.5, §4.6): vocabulary practice (linear stats, Custom
 * and Quick practice, the practice list), then a Memorize section with linear progress, the three
 * counts, the target and its pace, the star sky (React Native, hosted) and the review button.
 * Each source fails on its own.
 */
export function PracticeSwift() {
  const j = useJariya();
  const { columnWidth } = useLayout();
  const ready = useFirstFocus();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const due = useHifzDue(learnerId);
  const target = useTarget(learnerId);
  const vocab = useVocabSummary(learnerId);
  const chapters = useChapters();
  const skySize = Math.max(240, columnWidth - 40);

  const refresh = async () => {
    haptics.refresh();
    await Promise.allSettled(learnerId ? [summary.refetch(), due.refetch(), target.refetch(), vocab.refetch()] : [me.refetch()]);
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

  const memorized = summary.data?.memorized ?? 0;
  const n = due.data?.length ?? 0;
  return (
    <SwiftScreen title="Practice" column="narrow" trailing={trailing} onRefresh={refresh} testID="practice-swift">
      <PracticeHeaderSwift
        summary={vocab.data}
        error={vocab.error}
        onRetry={() => void vocab.refetch()}
        onCustom={() => router.push('/practice/surah')}
        onQuick={() => router.push('/practice/length?mode=meaning')}
      />
      <PracticeListSwift
        summary={vocab.data}
        dueCount={vocab.data?.due ?? 0}
        onWords={() => router.push('/practice/words')}
        onAudio={() => router.push('/practice/length?mode=audio')}
        onReview={() => router.push('/practice/length?mode=review')}
        onWordsBySurah={() => router.push('/practice/surah')}
        onWordPath={() => router.push('/practice/word-path')}
      />
      <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>{copy.memorizeSectionLabel}</Text>
      {summary.data ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={8}>
            <Text modifiers={[swiftFont('display', 20), foregroundStyle(j.ink)]}>Memorized</Text>
            <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{`${memorized.toLocaleString()} of ${TOTAL_AYAT.toLocaleString()} ayat in the Qur’an`}</Text>
            <ProgressView
              value={TOTAL_AYAT > 0 ? Math.min(1, memorized / TOTAL_AYAT) : 0}
              modifiers={[
                progressViewStyle('linear'),
                tint(j.accent),
                accessibilityLabel('Ayat memorized'),
                accessibilityValue(`${memorized} of ${TOTAL_AYAT}`),
              ]}
            />
          </VStack>
        </SwiftCard>
      ) : summary.error ? (
        <SwiftError error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <SwiftLoading label="Loading" />
      )}

      <HStack spacing={12} alignment="top">
        {summary.data ? (
          <>
            <Stat value={summary.data.memorized} label="Memorized" />
            <Stat value={summary.data.learning} label="Learning" accent />
          </>
        ) : null}
        {due.data ? <Stat value={n} label="Due today" /> : !due.error ? <SwiftLoading label="Loading" /> : null}
      </HStack>
      {due.error ? <SwiftError error={due.error} onRetry={() => void due.refetch()} /> : null}

      {target.error ? (
        <SwiftError error={target.error} onRetry={() => void target.refetch()} />
      ) : !target.data ? (
        <SwiftLoading label="Loading" />
      ) : target.data.target && target.data.progress ? (
        <SwiftCard testID="target-card">
          <VStack alignment="leading" spacing={8}>
            <HStack spacing={8}>
              <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(j.accent)]}>Target</Text>
              <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.ink)]}>{targetLine(target.data.target, target.data.progress, chapters.data ?? [])}</Text>
            </HStack>
            <ProgressView
              value={target.data.progress.total > 0 ? Math.min(1, target.data.progress.memorized / target.data.progress.total) : 0}
              modifiers={[
                progressViewStyle('linear'),
                tint(j.accent),
                accessibilityLabel(targetLabel(target.data.target, chapters.data ?? [])),
                accessibilityValue(`${target.data.progress.memorized} of ${target.data.progress.total} ayat`),
              ]}
            />
          </VStack>
        </SwiftCard>
      ) : (
        <SwiftCard onPress={() => learnerId && router.push(`/family/${learnerId}`)} label="Set a memorization target">
          <Text modifiers={[swiftFont('display', 18), foregroundStyle(j.ink)]}>Set a memorization target</Text>
          <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>Choose a juz or a range of surahs, and a weekly pace.</Text>
        </SwiftCard>
      )}

      <SwiftCard>
        <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>Each star is a surah. Memorized surahs shine brightest.</Text>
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

      {due.error ? null : due.data ? (
        <SwiftButton
          label={n === 0 ? 'Nothing to review today' : `Start review (${n} due)`}
          variant={n === 0 ? 'outlined' : 'filled'}
          disabled={n === 0}
          onPress={() => router.push('/review')}
        />
      ) : null}
    </SwiftScreen>
  );
}
