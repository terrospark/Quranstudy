import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { config } from '../../config';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useVocabSummary } from '../../api/vocab';
import { LadderHome } from '../../features/grammar/ladder/LadderHome';
import { ROADMAP_LABELS } from '../../features/learnRoadmap/labels';
import { FatihahLearn } from '../../features/fatihah/FatihahLearn';
import { LearnDoors } from '../../features/lessons/LearnPathList';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';

/**
 * The Learn tab, on every platform: the Arabic Ladder first (ADR 0022), then Al-Fātiḥah dyed into
 * its page ayah by ayah with the Malam (ADR 0010), Review and the door to word practice.
 */
export function LearnNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const due = useVocabSummary(learnerId).data?.due ?? 0;

  // Without /v1/me there is no learner, so every learner query stays idle: show the failure here.
  if (!me.data && me.error) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>{copy.learnAddProfile}</Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title={copy.tabLearn} right={<ProfileButton />} bottomInset={contentInset}>
      <View style={styles.stack}>
        {config.roadmapEnabled ? (
          <Pressable
            testID="roadmap-entry"
            accessibilityRole="button"
            accessibilityLabel={ROADMAP_LABELS.openRoadmap}
            accessibilityHint={ROADMAP_LABELS.openRoadmapHint}
            onPress={() => {
              void haptics.select();
              router.push('/practice/roadmap' as never);
            }}
            style={styles.entry}
          >
            <Card>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.also, { color: j.ink }]}>
                {ROADMAP_LABELS.openRoadmap}
              </Text>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.caption, { color: j.soft }]}>
                {ROADMAP_LABELS.openRoadmapHint}
              </Text>
            </Card>
          </Pressable>
        ) : null}
        <LadderHome />
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.also, { color: j.ink }]}>
          {copy.learnAlsoTitle}
        </Text>
        {learnerId ? <FatihahLearn key={learnerId} learnerId={learnerId} /> : null}
        <LearnDoors dueCount={due} topicCount={null} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  also: { fontFamily: font.display, fontSize: 22, lineHeight: 28, paddingHorizontal: 20, paddingTop: 8 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
  entry: { marginHorizontal: 20 },
});
