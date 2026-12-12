import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGrammarCatalog } from '../../api/grammar';
import { useActiveLearnerId } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Column } from '../../ui/primitives/Column';
import { RoundBack, leaveGrammar } from './GrammarHome';
import { useRoute } from './routeStore';
import { stopById } from './stops';
import { Visit } from './Visit';

/** A Look closer Visit, opened from the Grammar gallery or from the Madinah Route (`onRoute`). */
export function GrammarVisitScreen({ stopId, onRoute = false }: { stopId: string; onRoute?: boolean }) {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const learnerId = useActiveLearnerId();
  const catalog = useGrammarCatalog();
  const stop = stopById(stopId);
  const markFound = useRoute((s) => s.markFound);
  // On the Madinah Route, tapping the right word counts as found, however the Learner leaves (ADR 0013). Never graded.
  const found = () => {
    if (onRoute && stop && learnerId) markFound(learnerId, stop.id);
  };
  return (
    <View style={[styles.screen, { backgroundColor: j.bg }]} testID="grammar-visit">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 32 }}>
        <Column wide style={styles.content}>
          <RoundBack onPress={leaveGrammar} />
          {stop ? (
            <Visit
              key={stop.id}
              stop={stop}
              learnerId={learnerId ?? null}
              catalog={catalog.data?.items}
              onDone={leaveGrammar}
              onFound={found}
              doneLabel={onRoute ? copy.grammarRouteBack : copy.visitDone}
            />
          ) : (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.missing, { color: j.soft }]}>
              {copy.grammarTopicMissing}
            </Text>
          )}
        </Column>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16 },
  missing: { fontFamily: font.ui, fontSize: 16, lineHeight: 23 },
});
