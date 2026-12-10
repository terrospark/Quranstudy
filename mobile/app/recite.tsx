import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { copy } from '../src/copy';
import { ReciteScreen } from '../src/features/recite/ReciteScreen';
import { passageIdOf } from '../src/features/recite/recitedToday';
import { useRecitePassage } from '../src/features/recite/useRecitePassage';
import { ErrorCard } from '../src/ui/ErrorCard';
import { NativeOnly } from '../src/platform/NativeOnly';

/** Recite from memory, on the page. Opened from the Memorize tab's panel. */
function ReciteRoute() {
  const { status, passage, retry } = useRecitePassage();
  if (status === 'ready' && passage) return <ReciteScreen key={passageIdOf(passage)} passage={passage} />;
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
