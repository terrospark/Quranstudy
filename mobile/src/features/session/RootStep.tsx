import { QuranText } from '../../ui/QuranText';
import { router } from '../../navigation/router';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDate } from '../../api/dates';
import { useActiveLearnerId, useDailyPortion } from '../../api/queries';
import { useWordRoot } from '../../api/roots';
import { copy } from '../../copy';
import { useDailySession } from '../../state/dailySession';
import { useJariya } from '../../theme/theme';
import { Shimmer } from '../../ui/Shimmer';
import { RootAyahRow } from '../roots/RootAyahRow';
import { sheet } from '../reader/sheetStyles';
import { goNext } from './navigate';
import { useSessionRoot } from './rootPick';
import { SessionBar, useSessionBarVisible } from './SessionBar';
import { useStepGuard } from './useStepGuard';

/** A word from what was just read, shown in its ayah with its root. Moves on by itself if it cannot. */
export function RootStep() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  useStepGuard('root');
  const active = useSessionBarVisible('root');
  const learnerId = useActiveLearnerId();
  const dailyPortion = useDailyPortion(learnerId);
  const root = useSessionRoot(dailyPortion.data?.portion ?? null);
  const word = useWordRoot(root.location ?? '');

  // No root to show (not imported, a lookup failed, or no word qualified): skip without a word of error.
  const stuck = !dailyPortion.isPending && (root.unavailable || (!!root.location && !!word.error));
  const left = useRef(false);
  useEffect(() => {
    if (!stuck || !active || !learnerId || left.current) return;
    left.current = true;
    useDailySession.getState().complete(learnerId, 'root');
    goNext(learnerId, localDate(), { readRoute: '/reader/1', goalMet: !!dailyPortion.data?.today.completed });
  }, [stuck, active, learnerId, dailyPortion.data]);

  const info = word.data?.root ?? null;
  let body;
  if (dailyPortion.isPending || root.isPending || !root.location || word.isPending || !info) {
    body = <Shimmer width="100%" height={220} radius={20} />;
  } else {
    body = (
      <>
        <View style={[styles.card, { borderColor: j.outline }]}>
          <RootAyahRow location={root.location} verseKey={root.verseKey ?? ''} />
        </View>
        <QuranText accessibilityLanguage="ar" style={[styles.letters, { color: j.ink }]}>{info.letters.split('').join(' ')}</QuranText>
        {info.meaning.length > 0 && (
          <Text style={[sheet.rowText, { color: j.ink }]}>{copy.rootMeaning(info.meaning)}</Text>
        )}
        <Text style={[sheet.rowText, { color: j.muted }]}>{copy.thisWord(word.data!.formLabel)}</Text>
        <Text style={[sheet.rowText, { color: j.muted }]}>{copy.appearsTimes(info.occurrences, info.forms)}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.seeAll}
          onPress={() => router.push(`/root/${encodeURIComponent(info.letters)}`)}
          style={[sheet.button, styles.seeAll, { borderColor: j.outline }]}
        >
          <Text style={[sheet.buttonText, { color: j.ink }]}>{copy.seeAll}</Text>
        </Pressable>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: j.bg, paddingTop: insets.top }]}>
      <SessionBar step="root" />
      <ScrollView contentContainerStyle={[styles.body, { paddingBottom: insets.bottom + 24 }]}>
        <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
          {copy.rootOfTheDay}
        </Text>
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: { padding: 20, gap: 12 },
  card: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 20, overflow: 'hidden' },
  letters: { fontFamily: 'AmiriQuran', fontSize: 48, lineHeight: 96, textAlign: 'center', writingDirection: 'rtl' },
  seeAll: { alignSelf: 'flex-start', borderWidth: 1.5 },
});
