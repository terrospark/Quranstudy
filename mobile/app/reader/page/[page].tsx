import { useEffect } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';
import { usePageVerses } from '../../../src/api/queries';
import { useReaderSettings } from '../../../src/features/reader/readerSettings';
import { useJariya } from '../../../src/theme/theme';
import { AccessibleText as Text } from '../../../src/ui/AccessibleText';

export default function ReaderPage() {
  const { page } = useLocalSearchParams<{ page: string }>();
  const number = Number(page);
  const translationId = useReaderSettings((s) => s.translationId);
  const query = usePageVerses(number, translationId);
  const j = useJariya();

  useEffect(() => {
    if (query.data?.[0]) {
      const [chapter, verse] = query.data[0].verseKey.split(':').map(Number);
      router.replace(`/reader/${chapter}?verse=${verse}`);
    } else if (query.error || (query.data && query.data.length === 0)) {
      router.replace('/read');
    }
  }, [query.data, query.error]);

  return (
    <View accessibilityRole="progressbar" accessibilityLabel={`Opening page ${number}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: j.bg }}>
      <ActivityIndicator color={j.accent} />
      <Text style={{ color: j.soft, marginTop: 12 }}>Opening page {number}…</Text>
    </View>
  );
}
