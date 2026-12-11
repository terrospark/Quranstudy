import { router } from 'expo-router';
import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { useTeacherFeed, useUpdateTeacherPrefs, type FocusTrackType } from '../../../api/teacher';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { useLayout } from '../../../ui/primitives/useLayout';
import {
  SwiftButton,
  SwiftCard,
  SwiftRNHostView,
  swiftFont,
} from '../../../ui/swift';
import { ComprehensionMushafCard } from '../ComprehensionMushafCard';
import { MushafWordPreview } from '../MushafAyah';
import { SlateCard } from '../SlateCard';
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
  const updatePrefs = useUpdateTeacherPrefs(learnerId);
  const [refOpen, setRefOpen] = useState(false);

  // Ayah Lessons sit under the lesson path; if they cannot load, the path stays and this section hides.
  if (feed.error && !feed.data) return null;

  const data = feed.data;
  const activeTrack = data?.prefs.focus_track_type ?? 'prayer_surahs';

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

      {/* Hero Next i+1 Session card */}
      {data?.slate ? <SlateCard key={data.slate.verseKey} learnerId={learnerId} verseKey={data.slate.verseKey} /> : null}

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
            {data.nextTarget.example ? (
              <SwiftRNHostView>
                <MushafWordPreview verseKey={data.nextTarget.example.verseKey} location={data.nextTarget.example.location} />
              </SwiftRNHostView>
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

      {/* Reference Drawer */}
      <HStack spacing={12}>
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

      <ReferenceDrawer visible={refOpen} onClose={() => setRefOpen(false)} />
    </VStack>
  );
}
