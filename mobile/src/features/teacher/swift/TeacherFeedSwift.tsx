import { router } from 'expo-router';
import { Button, HStack, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import { useTeacherFeed, useUpdateTeacherPrefs, type FocusTrackType } from '../../../api/teacher';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { SwiftCard, SwiftError, swiftFont } from '../../../ui/swift';
import { ReferenceDrawer } from '../ReferenceDrawer';

interface Props {
  learnerId: string | null;
}

const TRACKS: ReadonlyArray<{ id: FocusTrackType; label: () => string }> = [
  { id: 'prayer_surahs', label: () => copy.teacherTrackPrayer },
  { id: 'juz_amma', label: () => copy.teacherTrackJuzAmma },
  { id: 'hifz_current', label: () => copy.teacherTrackHifz },
  { id: 'daily_portion', label: () => copy.teacherTrackDaily },
];

/** SwiftUI twin of TeacherFeed for iOS (ADR 0005 & ADR 0008). */
export function TeacherFeedSwift({ learnerId }: Props) {
  const j = useJariya();
  const feed = useTeacherFeed(learnerId);
  const updatePrefs = useUpdateTeacherPrefs(learnerId);
  const [refOpen, setRefOpen] = useState(false);

  if (feed.error && !feed.data) {
    return <SwiftError error={feed.error} onRetry={() => void feed.refetch()} />;
  }

  const data = feed.data;
  const activeTrack = data?.prefs.focus_track_type ?? 'prayer_surahs';
  const isIntuitive = data?.terminologyMode === 'intuitive';

  return (
    <VStack spacing={14}>
      <HStack spacing={8}>
        {TRACKS.map((t) => (
          <Button
            key={t.id}
            label={t.label()}
            onPress={() => {
              void haptics.select();
              updatePrefs.mutate({ focusTrackType: t.id });
            }}
          />
        ))}
        <Button
          label={copy.teacherReference}
          onPress={() => {
            void haptics.tick();
            setRefOpen(true);
          }}
        />
      </HStack>

      {data && data.dueCount > 0 ? (
        <SwiftCard>
          <Button
            label={`${copy.dueCount(data.dueCount)} · ${copy.reviewAndStrengthen}`}
            onPress={() => router.push('/practice/length?mode=review' as never)}
          />
        </SwiftCard>
      ) : null}

      {data?.nextTarget ? (
        <SwiftCard>
          <VStack spacing={8}>
            <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.goldText)]}>
              {copy.teacherNextSession}
              {data.coverage.totalTokens > 0 ? ` · ${data.coverage.percent}%` : ''}
            </Text>
            <Text modifiers={[swiftFont('reading', 28), foregroundStyle(j.ink)]}>
              {data.nextTarget.arabicLabel}
            </Text>
            {data.nextTarget.gloss ? (
              <Text modifiers={[swiftFont('ui', 15), foregroundStyle(j.soft)]}>
                {data.nextTarget.gloss}
              </Text>
            ) : null}
            <Button
              label={copy.teacherStartSession}
              onPress={() => {
                void haptics.select();
                router.push('/practice/teacher-session' as never);
              }}
            />
          </VStack>
        </SwiftCard>
      ) : null}

      {data?.spotlightRoot ? (
        <SwiftCard>
          <Button
            label={`${isIntuitive ? copy.teacherSarfForge : copy.teacherSarfForgeClassical} · ${Array.from(data.spotlightRoot).join(' ')}`}
            onPress={() =>
              router.push(`/practice/sarf?root=${encodeURIComponent(data.spotlightRoot!)}` as never)
            }
          />
        </SwiftCard>
      ) : null}

      <ReferenceDrawer visible={refOpen} onClose={() => setRefOpen(false)} />
    </VStack>
  );
}
