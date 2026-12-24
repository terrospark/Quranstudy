import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useActiveLearnerId, useMe } from '../../api/queries';
import { copy } from '../../copy';
import { router } from '../../navigation/router';
import { useIsGuest } from '../../state/auth';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { BackButton } from '../../ui/BackButton';
import { ErrorCard } from '../../ui/ErrorCard';
import { LargeTitle } from '../../ui/LargeTitle';
import { FatihahGuest, FatihahLearn } from './FatihahLearn';
import { PrayerSurahs } from './PrayerSurahs';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/learn'));

/**
 * Al-Fātiḥah dyed into its page ayah by ayah with the Malam (ADR 0010), and the short surahs of the
 * prayer after it (ADR 0029), on a screen of their own (ADR 0032).
 */
export function FatihahScreen() {
  const guest = useIsGuest();
  return (
    <LargeTitle title={copy.learnFatihahTitle} top={<BackButton testID="fatihah-back" onPress={leave} />}>
      <View style={styles.stack}>{guest ? <FatihahGuest /> : <ForLearner />}</View>
    </LargeTitle>
  );
}

function ForLearner() {
  const j = useJariya();
  const me = useMe();
  const learnerId = useActiveLearnerId();
  if (learnerId) {
    return (
      <>
        <FatihahLearn key={learnerId} learnerId={learnerId} />
        <PrayerSurahs key={`prayer-${learnerId}`} learnerId={learnerId} />
      </>
    );
  }
  if (me.data) return <Text style={[styles.note, { color: j.soft }]}>{copy.learnAddProfile}</Text>;
  return (
    <View style={styles.wait}>
      {me.error ? (
        <ErrorCard error={me.error} onRetry={() => void me.refetch()} />
      ) : (
        <ActivityIndicator accessibilityLabel={copy.grammarLoading} color={j.accent} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16, paddingTop: 8, paddingBottom: 32 },
  note: { fontFamily: font.ui, fontSize: 15, lineHeight: 22, paddingHorizontal: 20 },
  wait: { paddingHorizontal: 20 },
});
