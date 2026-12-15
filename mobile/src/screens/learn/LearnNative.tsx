import { StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { useVocabSummary } from '../../api/vocab';
import { LadderHome } from '../../features/grammar/ladder/LadderHome';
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
 * its page ayah by ayah with the Malam (ADR 0010), then the doors to Review and word practice.
 * The three sections are parted by a knotted thread rather than stacked as one column of cards.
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
        <LadderHome />
        <Knot />
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
          {copy.learnFatihahTitle}
        </Text>
        {learnerId ? <FatihahLearn key={learnerId} learnerId={learnerId} /> : null}
        <Knot />
        <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.section, { color: j.ink }]}>
          {copy.practiceSectionLabel}
        </Text>
        <LearnDoors dueCount={due} topicCount={null} />
      </View>
    </LargeTitle>
  );
}

/** Between the sections: a thread tied in a small gold knot, drawn rather than ruled. */
function Knot() {
  const j = useJariya();
  return (
    <View style={styles.knotRow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.knotThread, { backgroundColor: j.outline }]} />
      <View style={[styles.knot, { borderColor: j.gold }]} />
      <View style={[styles.knotThread, { backgroundColor: j.outline }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  section: { fontFamily: font.display, fontSize: 22, lineHeight: 28, paddingHorizontal: 20, marginBottom: -4 },
  knotRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20, paddingVertical: 10 },
  knotThread: { flex: 1, height: StyleSheet.hairlineWidth },
  knot: { width: 9, height: 9, borderWidth: 1.5, transform: [{ rotate: '45deg' }] },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
});
