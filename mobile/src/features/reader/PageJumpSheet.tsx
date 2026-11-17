import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import { useReaderPosition } from '../../state/readerPosition';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { JUZ_START_PAGES, clampMushafPage } from './pageIndex';

type JumpKind = 'page' | 'surah' | 'juz';

export function PageJumpSheet() {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const current = useReaderPosition((s) => s.lastPageNumber) ?? 1;
  const requestPage = useReaderPosition((s) => s.requestPage);
  const [kind, setKind] = useState<JumpKind>('page');
  const [value, setValue] = useState(String(current));

  const go = () => {
    const n = Number(value.trim());
    if (!Number.isInteger(n) || n < 1) return;
    let page: number;
    if (kind === 'juz') {
      if (n > JUZ_START_PAGES.length) return;
      page = JUZ_START_PAGES[n - 1]!;
    } else if (kind === 'surah') {
      const chapter = chapters.find((item) => item.id === n);
      if (!chapter) return;
      page = chapter.firstPage;
    } else {
      if (n > 604) return;
      page = n;
    }
    requestPage(clampMushafPage(page));
    router.back();
  };

  return (
    <View style={styles.body}>
      <Text style={[styles.title, { color: j.ink }]}>Jump to</Text>
      <View style={styles.tabs}>
        {(['page', 'surah', 'juz'] as const).map((choice) => (
          <Pressable
            key={choice}
            accessibilityRole="radio"
            accessibilityState={{ selected: kind === choice }}
            onPress={() => {
              setKind(choice);
              setValue(choice === 'page' ? String(current) : '');
            }}
            style={[styles.tab, { borderColor: kind === choice ? j.goldText : j.outline }]}
          >
            <Text style={{ color: j.ink, textTransform: 'capitalize' }}>{choice}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={{ color: j.muted, fontFamily: font.ui }}>
        {kind === 'page' ? 'Page number (1–604)' : kind === 'surah' ? 'Surah number (1–114)' : 'Juz’ number (1–30)'}
      </Text>
      <TextInput
        accessibilityLabel={`${kind} number`}
        keyboardType="number-pad"
        value={value}
        onChangeText={setValue}
        placeholder={kind === 'page' ? '1–604' : kind === 'surah' ? '1–114' : '1–30'}
        placeholderTextColor={j.muted}
        style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.card }]}
      />
      {kind === 'surah' && (
        <View style={styles.examples}>
          {[1, 2, 36, 55, 67, 114].map((id) => {
            const chapter = chapters.find((item) => item.id === id);
            return chapter ? (
              <Pressable key={id} onPress={() => setValue(String(id))} style={styles.example}>
                <Text style={{ color: j.goldText }}>{chapter.nameSimple}</Text>
              </Pressable>
            ) : null;
          })}
        </View>
      )}
      <Pressable accessibilityRole="button" onPress={go} style={[styles.go, { backgroundColor: j.accent }]}>
        <Text style={{ color: j.ink, fontFamily: font.uiMedium }}>Go</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, padding: 24, gap: 18 },
  title: { fontFamily: font.uiMedium, fontSize: 22 },
  tabs: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderRadius: 12 },
  input: { minHeight: 54, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontSize: 20 },
  examples: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  example: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 10, backgroundColor: '#00000008' },
  go: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
});
