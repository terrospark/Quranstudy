import { useState, type ReactNode } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { Verse } from '../../api/types';
import { copy } from '../../copy';
import { useTafsirReading } from '../../state/tafsirReading';
import { type as font } from '../../theme/type';
import { arabicA11y } from '../../ui/a11y';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { quranLtr } from '../../ui/quranDirection';
import { useReaderSettings } from '../reader/readerSettings';
import { arabicFace, wordText } from '../reader/script';
import { MushafAyah, wordsOnly } from '../teacher/MushafAyah';
import { ActionButton, GLYPHS, Glyph, IconButton, Segmented, Surface, type TafsirColours } from './TafsirChrome';
import { TAFSIR_BASE_SIZE, TAFSIR_SIZES, sizeStep, useTafsirPrefs } from './tafsirPrefs';
import { tafsirText } from './tafsirText';

/** A translation as plain words: footnote marks and markup removed. */
export const plainTranslation = (verse: Verse | undefined) =>
  (verse?.translations[0]?.text ?? '').replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<[^>]+>/g, '').trim();

/** A sheet over the tafsir: from the bottom on a phone, a centred dialog on a wide page. */
export function Panel({
  title,
  onClose,
  c,
  wide,
  children,
  testID,
}: {
  title: string;
  onClose: () => void;
  c: TafsirColours;
  wide: boolean;
  children: ReactNode;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[StyleSheet.absoluteFill, styles.scrim, wide ? styles.scrimWide : styles.scrimPhone]}>
      <Pressable accessibilityElementsHidden importantForAccessibility="no" onPress={onClose} style={StyleSheet.absoluteFill} />
      <Surface c={c} radius={32} style={[styles.panel, { backgroundColor: c.page }, wide && styles.panelWide]}>
        <View accessibilityViewIsModal style={styles.panelInner}>
          <View style={styles.panelHead}>
            <Text accessibilityRole="header" numberOfLines={2} style={[styles.panelTitle, { color: c.ink }]}>
              {title}
            </Text>
            <IconButton label={tafsirText.closeSheet} onPress={onClose}>
              <Glyph d={GLYPHS.close} color={c.ink} />
            </IconButton>
          </View>
          <ScrollView contentContainerStyle={styles.panelBody}>{children}</ScrollView>
        </View>
      </Surface>
    </View>
  );
}

function Row({ label, sub, c, first = false, children }: { label: string; sub?: string; c: TafsirColours; first?: boolean; children: ReactNode }) {
  return (
    <View style={[styles.row, !first && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.edge }]}>
      <View style={styles.rowLabel}>
        <Text style={[styles.rowTitle, { color: c.ink }]}>{label}</Text>
        {sub ? <Text style={[styles.rowSub, { color: c.muted }]}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

/** Text settings of the tafsir: size, line spacing, typeface, full screen. */
export function StylePanel({
  c,
  wide,
  fullScreen,
  onFullScreen,
  onClose,
}: {
  c: TafsirColours;
  wide: boolean;
  fullScreen: boolean;
  onFullScreen: (on: boolean) => void;
  onClose: () => void;
}) {
  const reading = useTafsirReading();
  const prefs = useTafsirPrefs();
  const step = sizeStep(reading.size);
  const setStep = (next: number) => reading.setSize(TAFSIR_SIZES[next]! / TAFSIR_BASE_SIZE);
  return (
    <Panel title={tafsirText.readingStyle} onClose={onClose} c={c} wide={wide} testID="tafsir-style-panel">
      <Row label={tafsirText.textSize} sub={tafsirText.sizes[step]} c={c} first>
        <View style={styles.pair}>
          <ActionButton label="A−" accessibilityLabel={tafsirText.smaller} onPress={() => setStep(step - 1)} disabled={step === 0} c={c} />
          <ActionButton label="A+" accessibilityLabel={tafsirText.larger} onPress={() => setStep(step + 1)} disabled={step === TAFSIR_SIZES.length - 1} c={c} />
        </View>
      </Row>
      <Row label={tafsirText.lineSpacing} c={c}>
        <Segmented
          label={tafsirText.lineSpacing}
          options={[{ value: 'compact', label: tafsirText.compact }, { value: 'roomy', label: tafsirText.roomy }]}
          value={prefs.spacing}
          onChange={prefs.setSpacing}
          c={c}
          pad={12}
        />
      </Row>
      <Row label={tafsirText.typeface} c={c}>
        <Segmented
          label={tafsirText.typeface}
          options={[{ value: 'sans', label: tafsirText.sans }, { value: 'serif', label: tafsirText.serif }]}
          value={prefs.typeface}
          onChange={prefs.setTypeface}
          c={c}
          pad={12}
        />
      </Row>
      {reading.language === 'en' && (
        <Row label={copy.tafsirArabicQuotes} c={c}>
          <Segmented
            label={copy.tafsirArabicQuotes}
            options={[{ value: 'off', label: tafsirText.off }, { value: 'on', label: tafsirText.on }]}
            value={reading.showArabic ? 'on' : 'off'}
            onChange={(next) => reading.setShowArabic(next === 'on')}
            c={c}
            pad={12}
          />
        </Row>
      )}
      <Row label={tafsirText.fullScreen} c={c}>
        <Segmented
          label={tafsirText.fullScreen}
          options={[{ value: 'off', label: tafsirText.off }, { value: 'on', label: tafsirText.on }]}
          value={fullScreen ? 'on' : 'off'}
          onChange={(next) => onFullScreen(next === 'on')}
          c={c}
          pad={12}
        />
      </Row>
      <Text style={[styles.note, { color: c.muted }]}>{tafsirText.arabicFace}</Text>
      <ActionButton label={tafsirText.done} onPress={onClose} c={c} filled height={48} />
    </Panel>
  );
}

/** What the chosen book is, and what this entry of it covers. */
export function BookPanel({
  title,
  about,
  rows,
  c,
  wide,
  onClose,
}: {
  title: string;
  about: string;
  rows: readonly (readonly [string, string])[];
  c: TafsirColours;
  wide: boolean;
  onClose: () => void;
}) {
  return (
    <Panel title={title} onClose={onClose} c={c} wide={wide} testID="tafsir-book-about">
      <Text style={[styles.about, { color: c.ink }]}>{about}</Text>
      <View>
        {rows.map(([label, value]) => (
          <View key={label} accessible style={[styles.fact, { borderTopColor: c.edge }]}>
            <Text style={[styles.factLabel, { color: c.muted }]}>{label}</Text>
            <Text style={[styles.factValue, { color: c.ink }]}>{value}</Text>
          </View>
        ))}
      </View>
      <ActionButton label={tafsirText.done} onPress={onClose} c={c} filled height={48} />
    </Panel>
  );
}

/** The ayah being explained: its Arabic and its translation. */
export function PinnedAyah({ verse, c, large = false }: { verse: Verse | undefined; c: TafsirColours; large?: boolean }) {
  const script = useReaderSettings((s) => s.script);
  if (!verse) return null;
  const face = arabicFace(script);
  const words = verse.words.filter((word) => word.charType === 'word').map((word) => wordText(word, script));
  const arabic = words.length ? words.join(' ') : verse.textUthmani;
  const meaning = plainTranslation(verse);
  const size = (large ? 30 : 24) * face.sizeFactor;
  return (
    <View testID="tafsir-pinned-ayah" style={large ? styles.pinnedLarge : styles.pinned}>
      {script === 'uthmani' ? (
        <MushafAyah verse={wordsOnly(verse)} size={large ? 30 : 24} ink={c.ink} asOne />
      ) : (
        <Text {...arabicA11y} style={[styles.arabic, { color: c.ink, fontFamily: face.family, fontSize: size, lineHeight: Math.round(size * Math.max(1.85, face.lineRatio)) }]}>
          {arabic}
        </Text>
      )}
      {meaning ? <Text style={[large ? styles.meaningLarge : styles.meaning, { color: c.muted }]}>{meaning}</Text> : null}
    </View>
  );
}

/** The surah's ayahs with a search by number or words; choosing one reads its tafsir. */
export function AyahList({
  verses,
  current,
  c,
  onChoose,
}: {
  verses: Verse[];
  current: string;
  c: TafsirColours;
  onChoose: (verseKey: string) => void;
}) {
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase().replace(/^\d+:/, '');
  const rows = verses
    .map((verse) => ({ key: verse.verseKey, number: verse.verseNumber, meaning: plainTranslation(verse) }))
    .filter((row) => !q || String(row.number) === q || row.meaning.toLowerCase().includes(q));
  return (
    <View style={styles.list}>
      <TextInput
        accessibilityLabel={tafsirText.searchAyahs}
        placeholder={tafsirText.searchPlaceholder}
        placeholderTextColor={c.muted}
        value={query}
        onChangeText={setQuery}
        autoCorrect={false}
        returnKeyType="search"
        style={[styles.search, { color: c.ink, backgroundColor: c.card, borderColor: c.edge }]}
      />
      <FlatList
        testID="tafsir-ayah-list"
        data={rows}
        keyExtractor={(row) => row.key}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={12}
        style={styles.listRows}
        ListEmptyComponent={
          <Text style={[styles.noMatch, { color: c.muted }]}>
            {tafsirText.noMatch(verses[0]?.verseNumber ?? 1, verses[verses.length - 1]?.verseNumber ?? 1)}
          </Text>
        }
        renderItem={({ item }) => {
          const on = item.key === current;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${copy.tafsirAyah(item.key)}. ${item.meaning}`}
              accessibilityState={{ selected: on }}
              onPress={() => onChoose(item.key)}
              style={[styles.ayahRow, { borderTopColor: c.edge }]}
            >
              <View style={[styles.badge, { backgroundColor: on ? c.fill : c.wash }]}>
                <Text style={[styles.badgeText, { color: on ? c.onFill : c.accent }]}>{item.key}</Text>
              </View>
              <Text numberOfLines={2} style={[styles.ayahMeaning, { color: c.ink }]}>
                {item.meaning}
              </Text>
            </Pressable>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { backgroundColor: 'rgba(0,0,0,0.32)', zIndex: 20 },
  scrimPhone: { justifyContent: 'flex-end', padding: 12 },
  scrimWide: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  panel: { maxHeight: 640, flexShrink: 1 },
  panelWide: { width: 480, maxWidth: '100%' },
  panelInner: { padding: 16, gap: 12, flexShrink: 1 },
  panelHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelTitle: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 17, paddingLeft: 4 },
  panelBody: { gap: 12, paddingHorizontal: 4, paddingBottom: 4 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10 },
  rowLabel: { flex: 1, gap: 1 },
  rowTitle: { fontFamily: font.uiSemiBold, fontSize: 15 },
  rowSub: { fontFamily: font.ui, fontSize: 12 },
  pair: { flexDirection: 'row', gap: 8 },
  note: { fontFamily: font.ui, fontSize: 12, lineHeight: 17 },
  about: { fontFamily: font.ui, fontSize: 15, lineHeight: 22.5 },
  fact: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  factLabel: { width: 96, fontFamily: font.uiSemiBold, fontSize: 13 },
  factValue: { flex: 1, fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  pinned: { gap: 6, paddingHorizontal: 6 },
  pinnedLarge: { gap: 10 },
  arabic: { ...quranLtr, textAlign: 'center', writingDirection: 'rtl' },
  meaning: { fontFamily: font.ui, fontSize: 13, lineHeight: 19, textAlign: 'center' },
  meaningLarge: { fontFamily: font.ui, fontSize: 15, lineHeight: 22.5, textAlign: 'center' },
  list: { flex: 1, gap: 12, minHeight: 0 },
  listRows: { flex: 1 },
  search: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 16, fontFamily: font.ui, fontSize: 15 },
  noMatch: { fontFamily: font.ui, fontSize: 14, lineHeight: 21, paddingVertical: 12 },
  ayahRow: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  badge: { minWidth: 46, height: 36, borderRadius: 12, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  ayahMeaning: { flex: 1, fontFamily: font.ui, fontSize: 14, lineHeight: 19 },
});
