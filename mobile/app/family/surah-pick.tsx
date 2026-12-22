import { copy } from '../../src/copy';
import { FlashList } from '@shopify/flash-list';
import { useLocalSearchParams } from 'expo-router';
import { router } from '../../src/navigation/router';
import { Pressable, View } from 'react-native';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useChapters } from '../../src/api/queries';
import type { Chapter } from '../../src/api/types';
import { useTargetDraft, type SurahField } from '../../src/features/family/targetDraft';
import { sheet } from '../../src/features/reader/sheetStyles';
import { haptics } from '../../src/haptics';
import { useJariya } from '../../src/theme/theme';
import { ErrorCard } from '../../src/ui/ErrorCard';
import { SfSymbol } from '../../src/ui/native/Symbol';
import { Shimmer } from '../../src/ui/Shimmer';

/** The surah list for the target sheet's From / To: its own scrolling list, not a nested ScrollView. */
export default function SurahPickSheet() {
  const j = useJariya();
  const { field: raw } = useLocalSearchParams<{ id: string; field: string }>();
  const field: SurahField = raw === 'to' ? 'to' : 'from';
  const chosen = useTargetDraft((s) => s[field]);
  const chapters = useChapters();
  const title = field === 'from' ? copy.targetFromSurah : copy.targetToSurah;

  const choose = (c: Chapter) => {
    void haptics.select();
    useTargetDraft.getState().pick(field, c.id);
    router.back();
  };

  let body;
  if (!chapters.data && chapters.error) {
    body = (
      <View style={sheet.body}>
        <ErrorCard error={chapters.error} onRetry={() => void chapters.refetch()} />
      </View>
    );
  } else if (!chapters.data) {
    body = (
      <View accessible accessibilityLabel={copy.readLoading} accessibilityRole="progressbar" style={sheet.body}>
        <Shimmer width="100%" height={240} radius={14} />
      </View>
    );
  } else {
    body = (
      <FlashList
        data={chapters.data}
        keyExtractor={(c) => String(c.id)}
        extraData={chosen}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        renderItem={({ item: c }) => {
          const checked = c.id === chosen;
          const label = `${c.id} · ${c.nameSimple}`;
          return (
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked }}
              onPress={() => choose(c)}
              style={sheet.row}
            >
              <Text style={[sheet.rowText, { color: j.ink }]}>{label}</Text>
              {checked ? <SfSymbol name="check" color={j.accent} /> : null}
            </Pressable>
          );
        }}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 8 }]}>
        {title}
      </Text>
      {body}
    </View>
  );
}
