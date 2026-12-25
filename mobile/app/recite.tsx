import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { copy } from '../src/copy';
import { ReciteScreen } from '../src/features/recite/ReciteScreen';
import { useReciteEnding } from '../src/features/recite/useReciteEnding';
import { useRecitePassage } from '../src/features/recite/useRecitePassage';
import { ErrorCard } from '../src/ui/ErrorCard';
import { NativeOnly } from '../src/platform/NativeOnly';

/** Recite from memory, on the page. Opened from the Memorize tab's panel. */
function ReciteRoute() {
  const found = useRecitePassage();
  const { passage, ending } = useReciteEnding(found);
  if (passage && ending) return <ReciteScreen passage={passage} ending={ending} />;
  const { status, retry } = found;
  return (
    <View style={styles.center}>
      {status === 'error' ? (
        <ErrorCard error={new Error(copy.errorMemorize)} onRetry={retry} />
      ) : (
        <View accessible accessibilityRole="progressbar" accessibilityLabel={copy.grammarLoading}>
          <ActivityIndicator />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 } });

/** Browser build: the "this is in the Jariya app" card (src/platform/webPolicy). Phones: the screen. */
export default function ReciteGate() {
  return (
    <NativeOnly feature="recite">
      <ReciteRoute />
    </NativeOnly>
  );
}
