import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { useActiveLearnerId, useChapters, useHifzSummary, useMe } from '../../api/queries';
import { QuranSky } from '../../features/memorize/QuranSky';
import { ReviewButton, SummaryChips } from '../../features/memorize/SummaryChips';
import { TargetCard } from '../../features/memorize/TargetCard';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { OrnamentDivider } from '../../ui/OrnamentDivider';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { useFirstFocus } from '../../ui/useFirstFocus';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/memorize'));

/** Dedicated React Native Hifz & Memorization workspace reached from /hifz. */
export function MemorizeWorkspaceNative() {
  const j = useJariya();
  const ready = useFirstFocus();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const summary = useHifzSummary(learnerId);
  const chapters = useChapters();

  const back = (
    <Pressable accessibilityRole="button" accessibilityLabel={copy.readerBack} onPress={leave} style={styles.back}>
      <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.readerBack}</Text>
    </Pressable>
  );

  if (!me.data && me.error) {
    return (
      <LargeTitle title={copy.yourMemorizing} top={back} right={<ProfileButton />}>
        <View style={styles.stack}>
          <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
        </View>
      </LargeTitle>
    );
  }

  if (me.data && !learnerId) {
    return (
      <LargeTitle title={copy.yourMemorizing} top={back} right={<ProfileButton />}>
        <Card style={styles.empty}>
          <Text style={[styles.caption, { color: j.soft }]}>{copy.learnAddProfile}</Text>
        </Card>
      </LargeTitle>
    );
  }

  return (
    <LargeTitle title={copy.yourMemorizing} top={back} right={<ProfileButton />}>
      <View style={styles.stack}>
        <Text style={[styles.caption, styles.pad, { color: j.soft }]}>{copy.memorizeRowSubtitle}</Text>
        <TargetCard learnerId={learnerId} />
        <SummaryChips learnerId={learnerId} />
        <View style={styles.pad}>
          <OrnamentDivider />
        </View>
        <View style={styles.sky}>
          <Text style={[styles.caption, { color: j.soft }]}>{copy.skyCaption}</Text>
          {ready ? (
            <QuranSky
              summary={summary.data}
              chapters={chapters.data}
              onSelect={(n) => {
                void haptics.select();
                router.push(`/memorize/surah/${n}`);
              }}
            />
          ) : (
            <View style={styles.pendingSky} />
          )}
        </View>
        <ReviewButton learnerId={learnerId} />
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
  stack: { gap: 16, paddingTop: 4 },
  pad: { paddingHorizontal: 20 },
  sky: { paddingHorizontal: 20, gap: 8 },
  pendingSky: { width: '100%', aspectRatio: 1 },
  caption: { fontFamily: font.reading, fontSize: 16, lineHeight: 22 },
  empty: { marginHorizontal: 20, padding: 20 },
});
