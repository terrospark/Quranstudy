import { useContext, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { Icon } from '../../ui/icons';
import { t } from '../../i18n/store';

export interface AyahPickerColours {
  background: string;
  ink: string;
  mutedInk: string;
  borderInk: string;
  cardBg: string;
  accentInk: string;
  accentFaint: string;
}

interface Props {
  visible: boolean;
  chapters: Chapter[] | undefined;
  /** The ayah open now, so its surah and number start highlighted. */
  current: string;
  colours: AyahPickerColours;
  onChoose(verseKey: string): void;
  onClose(): void;
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Matches a surah by number, simple name (ignoring apostrophes and hyphens) or Arabic name. */
export function matchesSurah(chapter: Chapter, query: string): boolean {
  const q = query.trim();
  if (!q) return true;
  if (/^\d+$/.test(q)) return String(chapter.id).startsWith(q);
  return plain(chapter.nameSimple).includes(plain(q)) || chapter.nameArabic.includes(q) || plain(chapter.translatedName ?? '').includes(plain(q));
}

/** Two steps in one sheet: pick a surah, then the ayah in it, to read that ayah's tafsir. */
export function AyahPicker({ visible, chapters, current, colours, onChoose, onClose }: Props) {
  const insets = useContext(SafeAreaInsetsContext) ?? { top: 0, bottom: 24, left: 0, right: 0 };
  const [currentChapter, currentVerse] = current.split(':').map(Number);
  const [surah, setSurah] = useState<Chapter | null>(null);
  const [query, setQuery] = useState('');
  const list = useMemo(() => (chapters ?? []).filter((c) => matchesSurah(c, query)), [chapters, query]);
  const c = colours;

  const close = () => {
    setSurah(null);
    setQuery('');
    onClose();
  };
  const choose = (key: string) => {
    void haptics.select();
    setSurah(null);
    setQuery('');
    onChoose(key);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
      <View testID="tafsir-ayah-picker" style={[styles.sheet, { backgroundColor: c.background, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.topRow}>
          {surah ? (
            <Pressable accessibilityRole="button" accessibilityLabel={copy.tafsirBackToSurahs} onPress={() => setSurah(null)} hitSlop={8} style={styles.iconButton}>
              <Icon name="back" color={c.ink} size={20} />
            </Pressable>
          ) : (
            <View style={styles.iconButton} />
          )}
          <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, { color: c.ink }]}>
            {surah ? copy.tafsirPickAyah(surah.nameSimple) : copy.tafsirChooseAyah}
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel={copy.readerClose} onPress={close} hitSlop={8} style={styles.iconButton}>
            <Icon name="close" color={c.ink} size={20} />
          </Pressable>
        </View>

        {surah ? (
          <FlatList
            key="ayahs"
            data={Array.from({ length: surah.versesCount }, (_, i) => i + 1)}
            keyExtractor={(n) => String(n)}
            numColumns={6}
            columnWrapperStyle={styles.gridRow}
            contentContainerStyle={styles.grid}
            renderItem={({ item: n }) => {
              const here = surah.id === currentChapter && n === currentVerse;
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('ayahLabel', { n })}
                  accessibilityState={{ selected: here }}
                  onPress={() => choose(`${surah.id}:${n}`)}
                  style={({ pressed }) => [
                    styles.cell,
                    { borderColor: here ? c.accentInk : c.borderInk, backgroundColor: here ? c.accentFaint : c.cardBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.cellText, { color: here ? c.accentInk : c.ink }]}>{n}</Text>
                </Pressable>
              );
            }}
          />
        ) : (
          <>
            <View style={[styles.search, { borderColor: c.borderInk, backgroundColor: c.cardBg }]}>
              <Icon name="search" color={c.mutedInk} size={18} />
              <TextInput
                accessibilityLabel={copy.tafsirFindSurah}
                placeholder={copy.tafsirFindSurah}
                placeholderTextColor={c.mutedInk}
                value={query}
                onChangeText={setQuery}
                autoCorrect={false}
                style={[styles.input, { color: c.ink }]}
              />
            </View>
            <FlatList
              key="surahs"
              data={list}
              keyExtractor={(ch) => String(ch.id)}
              keyboardShouldPersistTaps="handled"
              initialNumToRender={20}
              renderItem={({ item: ch }) => {
                const here = ch.id === currentChapter;
                return (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${ch.id}. ${ch.nameSimple}`}
                    accessibilityState={{ selected: here }}
                    onPress={() => {
                      void haptics.select();
                      // A one-ayah choice needs no second step.
                      if (ch.versesCount <= 1) choose(`${ch.id}:1`);
                      else setSurah(ch);
                    }}
                    style={({ pressed }) => [styles.surahRow, { borderBottomColor: c.borderInk }, pressed && styles.pressed]}
                  >
                    <View style={[styles.number, { borderColor: here ? c.accentInk : c.borderInk, backgroundColor: here ? c.accentFaint : 'transparent' }]}>
                      <Text style={[styles.numberText, { color: here ? c.accentInk : c.mutedInk }]}>{ch.id}</Text>
                    </View>
                    <View style={styles.surahText}>
                      <Text numberOfLines={1} style={[styles.surahName, { color: c.ink }]}>{ch.nameSimple}</Text>
                      <Text numberOfLines={1} style={[styles.surahMeta, { color: c.mutedInk }]}>{t('surahFacts.ayahs', { n: ch.versesCount })}</Text>
                    </View>
                    <Text style={[styles.arabicName, { color: c.ink }]}>{ch.nameArabic}</Text>
                  </Pressable>
                );
              }}
            />
          </>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1, paddingTop: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, marginBottom: 10 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'center', fontFamily: font.uiSemiBold, fontSize: 17 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, minHeight: 44 },
  input: { flex: 1, fontFamily: font.ui, fontSize: 16, paddingVertical: 10 },
  surahRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth },
  number: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  surahText: { flex: 1 },
  surahName: { fontFamily: font.uiSemiBold, fontSize: 16 },
  surahMeta: { fontFamily: font.ui, fontSize: 12, marginTop: 2 },
  arabicName: { fontSize: 20 },
  grid: { paddingHorizontal: 12, paddingBottom: 24, gap: 8 },
  gridRow: { gap: 8 },
  cell: { flex: 1, aspectRatio: 1, maxWidth: '15.5%', borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  cellText: { fontFamily: font.uiSemiBold, fontSize: 15 },
  pressed: { opacity: 0.6 },
});
