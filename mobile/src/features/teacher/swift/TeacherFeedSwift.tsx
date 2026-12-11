import { router } from 'expo-router';
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import {
  useArabicLabPairs,
  useTeacherFeed,
  useUpdateTeacherPrefs,
  type FocusTrackType,
} from '../../../api/teacher';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useLanguageCode } from '../../../i18n/store';
import { useJariya } from '../../../theme/theme';
import { useLayout } from '../../../ui/primitives/useLayout';
import {
  SwiftButton,
  SwiftCard,
  SwiftError,
  SwiftRNHostView,
  swiftFont,
} from '../../../ui/swift';
import { ComprehensionMushafCard } from '../ComprehensionMushafCard';
import { ArabicLabSandbox } from '../IrabSwitchboard';
import { ReferenceDrawer } from '../ReferenceDrawer';

interface Props {
  learnerId: string | null;
}

const ROW_1_TRACKS: ReadonlyArray<{ id: FocusTrackType; label: () => string }> = [
  { id: 'prayer_surahs', label: () => copy.teacherTrackPrayer },
  { id: 'juz_amma', label: () => copy.teacherTrackJuzAmma },
];
const ROW_2_TRACKS: ReadonlyArray<{ id: FocusTrackType; label: () => string }> = [
  { id: 'hifz_current', label: () => copy.teacherTrackHifz },
  { id: 'daily_portion', label: () => copy.teacherTrackDaily },
];

/** SwiftUI twin of TeacherFeed for iOS (ADR 0005 & ADR 0008). */
export function TeacherFeedSwift({ learnerId }: Props) {
  const j = useJariya();
  const { columnWidth } = useLayout();
  const feed = useTeacherFeed(learnerId);
  const arabicLab = useArabicLabPairs();
  const uiLang = useLanguageCode();
  const labLang: 'en' | 'ar' | 'ha' = uiLang === 'ar' || uiLang === 'ha' ? uiLang : 'en';
  const updatePrefs = useUpdateTeacherPrefs(learnerId);
  const [refOpen, setRefOpen] = useState(false);

  if (feed.error && !feed.data) {
    return <SwiftError error={feed.error} onRetry={() => void feed.refetch()} />;
  }

  const data = feed.data;
  const activeTrack = data?.prefs.focus_track_type ?? 'prayer_surahs';
  const isIntuitive = data?.terminologyMode === 'intuitive';

  return (
    <VStack alignment="leading" spacing={16}>
      {/* Clean 2x2 Focus Track selector (no cramped wrapping) */}
      <VStack alignment="leading" spacing={8}>
        <HStack spacing={10}>
          {ROW_1_TRACKS.map((t) => {
            const active = activeTrack === t.id;
            return (
              <SwiftCard
                key={t.id}
                label={t.label()}
                onPress={() => {
                  void haptics.select();
                  updatePrefs.mutate({ focusTrackType: t.id });
                }}
              >
                <Text
                  modifiers={[
                    swiftFont('uiSemiBold', 14),
                    foregroundStyle(active ? j.goldText : j.ink),
                  ]}
                >
                  {t.label()}
                </Text>
              </SwiftCard>
            );
          })}
        </HStack>
        <HStack spacing={10}>
          {ROW_2_TRACKS.map((t) => {
            const active = activeTrack === t.id;
            return (
              <SwiftCard
                key={t.id}
                label={t.label()}
                onPress={() => {
                  void haptics.select();
                  updatePrefs.mutate({ focusTrackType: t.id });
                }}
              >
                <Text
                  modifiers={[
                    swiftFont('uiSemiBold', 14),
                    foregroundStyle(active ? j.goldText : j.ink),
                  ]}
                >
                  {t.label()}
                </Text>
              </SwiftCard>
            );
          })}
        </HStack>
      </VStack>

      {/* Unified Review due card (only when due > 0) */}
      {data && data.dueCount > 0 ? (
        <SwiftCard
          label={`${copy.reviewAndStrengthen}, ${copy.dueCount(data.dueCount)}`}
          onPress={() => {
            void haptics.select();
            router.push('/practice/length?mode=review' as never);
          }}
        >
          <HStack>
            <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink)]}>
              {copy.reviewAndStrengthen}
            </Text>
            <Spacer />
            <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.goldText)]}>
              {copy.dueCount(data.dueCount)}
            </Text>
          </HStack>
        </SwiftCard>
      ) : null}

      {/* Hero Next i+1 Session card */}
      {data?.nextTarget ? (
        <SwiftCard>
          <VStack alignment="leading" spacing={10}>
            <HStack>
              <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>
                {copy.teacherNextSession}
              </Text>
              <Spacer />
              {data.coverage.totalTokens > 0 ? (
                <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.soft)]}>
                  {`${data.coverage.percent}%`}
                </Text>
              ) : null}
            </HStack>
            <Text modifiers={[swiftFont('reading', 30), foregroundStyle(j.ink)]}>
              {data.nextTarget.arabicLabel}
            </Text>
            {data.nextTarget.gloss ? (
              <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
                {data.nextTarget.gloss}
              </Text>
            ) : null}
            {data.nextTarget.corpusOccurrences > 0 ? (
              <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
                {`${data.nextTarget.corpusOccurrences}×`}
              </Text>
            ) : null}
            <SwiftButton
              label={copy.teacherStartSession}
              onPress={() => {
                void haptics.select();
                router.push('/practice/teacher-session' as never);
              }}
            />
          </VStack>
        </SwiftCard>
      ) : null}

      {/* Generalized 604-Page Comprehension Lens card */}
      <SwiftRNHostView>
        <ComprehensionMushafCard learnerId={learnerId} pageNumber={1} initialWidth={columnWidth} />
      </SwiftRNHostView>

      {/* Sarf Forge spotlight + Reference Drawer */}
      <HStack spacing={12}>
        {data?.spotlightRoot ? (
          <SwiftCard
            label={isIntuitive ? copy.teacherSarfForge : copy.teacherSarfForgeClassical}
            onPress={() => {
              void haptics.select();
              router.push(`/practice/sarf?root=${encodeURIComponent(data.spotlightRoot!)}` as never);
            }}
          >
            <VStack alignment="leading" spacing={4}>
              <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>
                {isIntuitive ? copy.teacherSarfForge : copy.teacherSarfForgeClassical}
              </Text>
              <Text modifiers={[swiftFont('reading', 20), foregroundStyle(j.goldText)]}>
                {Array.from(data.spotlightRoot).join(' ')}
              </Text>
            </VStack>
          </SwiftCard>
        ) : null}

        <SwiftCard
          label={copy.teacherReference}
          onPress={() => {
            void haptics.tick();
            setRefOpen(true);
          }}
        >
          <VStack alignment="leading" spacing={4}>
            <Text modifiers={[swiftFont('uiSemiBold', 14), foregroundStyle(j.ink)]}>
              {copy.teacherReference}
            </Text>
            <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.soft)]}>
              {copy.teacherReferenceLexicon}
            </Text>
          </VStack>
        </SwiftCard>
      </HStack>

      {/* Clearly badged non-Quranic Arabic Lab vowel-flip sandbox */}
      {arabicLab.data?.pairs[0] ? (
        <SwiftRNHostView>
          <ArabicLabSandbox pair={arabicLab.data.pairs[0]} lang={labLang} />
        </SwiftRNHostView>
      ) : null}

      <ReferenceDrawer visible={refOpen} onClose={() => setRefOpen(false)} />
    </VStack>
  );
}
