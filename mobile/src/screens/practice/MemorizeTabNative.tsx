import { router, useIsFocused } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { TodayNewAyat } from '../../features/methods/TodayNewAyat';
import { inMvp } from '../../features/mvp';
import { ReciteCard } from '../../features/recite/ReciteCard';
import { useRecitePassage } from '../../features/recite/useRecitePassage';
import { useReciteSession } from '../../features/recite/useReciteSession';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { Row } from '../../ui/primitives/Row';

/** Where the tab's two rows lead. /hifz is "Your memorizing"; /memorize is this tab's own address. */
export const MEMORIZING_ROUTE = '/hifz';
export const REVIEW_ROUTE = '/review';
export const HIFZ_TEST_ROUTE = '/hifz-test';
export const openMemorizing = () => router.push(MEMORIZING_ROUTE as never);
export const openReview = () => router.push(REVIEW_ROUTE as never);
export const openHifzTest = () => router.push(HIFZ_TEST_ROUTE as never);

/** The recite card with its passage and session. Mounted only when reciting is part of the app. */
function ReciteSection() {
  const j = useJariya();
  const found = useRecitePassage();
  const view = useReciteSession(found.passage, useIsFocused());
  if (found.status === 'error') {
    return <ErrorCard error={new Error(copy.errorMemorize)} onRetry={found.retry} message={copy.errorMemorize} />;
  }
  if (!found.passage) {
    return (
      <Card style={styles.loading}>
        <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading}>
          <ActivityIndicator color={j.soft} />
        </View>
      </Card>
    );
  }
  return <ReciteCard view={view} passage={found.passage} onReview={openReview} />;
}

/** Memorize tab: recite aloud first, then the way to progress and review. */
export function MemorizeTabNative() {
  const j = useJariya();
  const contentInset = useTabContentInset();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  const frame = (body: React.ReactNode) => (
    <LargeTitle title={copy.tabMemorize} right={<ProfileButton />} bottomInset={contentInset}>
      <View style={styles.stack}>{body}</View>
    </LargeTitle>
  );

  if (!me.data && me.error) return frame(<ErrorCard error={me.error} onRetry={() => void me.refetch()} />);
  if (me.data && !learnerId) {
    return frame(
      <Card style={styles.empty}>
        <Text style={[styles.caption, { color: j.soft }]}>{copy.learnAddProfile}</Text>
      </Card>,
    );
  }
  return frame(
    <>
      <Card style={styles.rows}>
        <Row icon="star" label={copy.yourMemorizing} subtitle={copy.memorizeRowSubtitle} onPress={openMemorizing} />
        <Row icon="sparkle" label={copy.reviewAndStrengthen} onPress={openReview} last={!inMvp('hifzTest')} />
        {inMvp('hifzTest') ? (
          <Row icon="target" label={copy.hifzTestTitle} subtitle={copy.hifzTestRowSubtitle} onPress={openHifzTest} last />
        ) : null}
      </Card>
      <TodayNewAyat learnerId={learnerId} />
      {inMvp('recite') ? <ReciteSection /> : null}
    </>,
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8 },
  caption: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  empty: { marginHorizontal: 20, padding: 20 },
  loading: { marginHorizontal: 20, padding: 20, minHeight: 96, justifyContent: 'center' },
  rows: { marginHorizontal: 20 },
});
