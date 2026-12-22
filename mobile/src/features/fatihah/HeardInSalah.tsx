import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { localDate } from '../../api/dates';
import { useVerseByKey } from '../../api/queries';
import { useFatihahJourney } from '../../api/teacher';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useAnnounce } from '../../ui/a11y';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { translationForDisplay } from '../reader/VerseTile';
import { MushafAyah } from '../teacher/MushafAyah';
import { ayahToListenFor, useHeardInSalah } from './heardInSalah';

/**
 * Once a day: did you hear this ayah in your salah? It carries what was learned into the prayer
 * itself. Either answer is a good one; nothing is scored, kept as a history or sent anywhere.
 */
export function HeardInSalah({ learnerId }: { learnerId: string }) {
  const today = localDate();
  const verseKey = ayahToListenFor(useFatihahJourney(learnerId).data, today);
  return verseKey ? <Question key={verseKey} learnerId={learnerId} verseKey={verseKey} today={today} /> : null;
}

function Question({ learnerId, verseKey, today }: { learnerId: string; verseKey: string; today: string }) {
  const j = useJariya();
  const verse = useVerseByKey(verseKey);
  const last = useHeardInSalah((s) => s.last[learnerId]);
  const answer = useHeardInSalah((s) => s.answer);
  const said = last?.day === today ? last : null;
  const translation = translationForDisplay(verse.data?.translations?.[0]?.text ?? '').trim() || null;
  useAnnounce(said ? [translation, said.heard ? copy.heardYesAfter : copy.heardNotYetAfter].filter(Boolean).join(' ') : null);
  // There is nothing to ask about without the ayah itself, and the section above has its own error.
  if (!verse.data && verse.isError) return null;
  return (
    <View style={styles.stack}>
      <Card style={styles.card} testID="heard-in-salah">
        <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>{copy.heardTitle}</Text>
        {verse.data ? <MushafAyah verse={verse.data} size={26} /> : <ActivityIndicator color={j.accent} />}
        {said ? (
          <View style={styles.after} accessibilityLiveRegion="polite" testID="heard-after">
            {/* The meaning waits for the answer, so there is a moment to recall it first. */}
            {translation ? (
              <Text style={[styles.body, { color: j.ink }]} testID="heard-meaning">{translation}</Text>
            ) : null}
            <Text style={[styles.body, { color: j.soft }]}>{said.heard ? copy.heardYesAfter : copy.heardNotYetAfter}</Text>
          </View>
        ) : verse.data ? (
          <>
            <Text style={[styles.body, { color: j.soft }]}>{copy.heardHint}</Text>
            <ActionButton label={copy.heardYes} variant="tinted" onPress={() => answer(learnerId, today, true)} />
            <ActionButton label={copy.heardNotYet} variant="plain" onPress={() => answer(learnerId, today, false)} />
          </>
        ) : null}
        <Text style={[styles.note, { color: j.soft }]}>{copy.heardPrivate}</Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { paddingHorizontal: 20 },
  card: { padding: 18, gap: 12 },
  after: { gap: 8 },
  title: { fontFamily: font.display, fontSize: 21, lineHeight: 27 },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 22 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
});
