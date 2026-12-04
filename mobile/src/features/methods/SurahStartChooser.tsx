import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Card } from '../../ui/primitives/Card';
import { Stepper } from '../hifzTest/TestSetup';

const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), hi);

/**
 * Where to start learning new ayat: a surah and its first ayah. Picking another surah starts it
 * again at ayah 1. The caller keeps the choice; this only draws it and reports changes.
 */
export function SurahStartChooser({
  chapter,
  from,
  onChange,
}: {
  chapter: number;
  from: number;
  onChange: (chapter: number, from: number) => void;
}) {
  const j = useJariya();
  const chapters = useChapters();
  const [open, setOpen] = useState(false);
  const info = chapters.data?.find((c) => c.id === chapter);
  const name = info?.nameSimple ?? copy.surahNumber(chapter);
  // Until the surah list arrives, only the first ayah can be promised.
  const count = info?.versesCount ?? 1;

  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${copy.chooseSurah}, ${name}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={[styles.surahButton, { borderColor: j.outline, backgroundColor: j.surface }]}
      >
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.name, { color: j.ink }]}>
          {name}
        </Text>
      </Pressable>
      {open && chapters.data ? (
        <View>
          {chapters.data.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={c.nameSimple}
              accessibilityState={{ selected: c.id === chapter }}
              onPress={() => {
                void haptics.select();
                onChange(c.id, 1);
                setOpen(false);
              }}
              style={styles.row}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.rowText, { color: c.id === chapter ? j.ink : j.soft }]}>
                {c.nameSimple}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <Stepper label={copy.hifzTestFrom} value={clamp(from, 1, count)} min={1} max={count} onChange={(n) => onChange(chapter, n)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginHorizontal: 20, padding: 16, gap: 8 },
  surahButton: { minHeight: 48, borderWidth: 1, borderRadius: 14, paddingHorizontal: 14, justifyContent: 'center' },
  name: { fontFamily: 'Inter-SemiBold', fontSize: 17, lineHeight: 24 },
  row: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14 },
  rowText: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22 },
});
