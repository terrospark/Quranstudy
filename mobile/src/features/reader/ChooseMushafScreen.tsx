import { router } from 'expo-router';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { config } from '../../config';
import { useReaderSettings, type ReaderEdition } from './readerSettings';

const EDITIONS: { id: ReaderEdition; title: string; subtitle: string; page: string }[] = [
  { id: 'madinah-print', title: 'Madinah Mushaf (print)', subtitle: 'Scanned King Fahd Complex pages', page: '1' },
  { id: 'typeset', title: 'Typeset Uthmani', subtitle: 'Selectable Quran text with word highlights', page: '2' },
];

export function ChooseMushafScreen() {
  const j = useJariya();
  const edition = useReaderSettings((s) => s.edition);
  const setEdition = useReaderSettings((s) => s.setEdition);
  const setLayout = useReaderSettings((s) => s.setLayout);
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <Text style={[styles.title, { color: j.ink }]}>Choose Mushaf</Text>
      <Text style={[styles.intro, { color: j.muted }]}>Select how pages appear in Mushaf layout.</Text>
      {EDITIONS.map((choice) => {
        const selected = edition === choice.id;
        return (
          <Pressable
            key={choice.id}
            accessibilityRole="radio"
            accessibilityLabel={choice.title}
            accessibilityState={{ selected }}
            onPress={() => {
              setEdition(choice.id);
              setLayout('mushaf');
              router.back();
            }}
            style={[
              styles.card,
              { backgroundColor: j.card, borderColor: selected ? j.goldText : j.outline },
            ]}
          >
            <View style={[styles.thumbnail, { backgroundColor: choice.id === 'madinah-print' ? '#efe4c9' : '#f6f0e5' }]}>
              {choice.id === 'madinah-print' ? (
                <Image source={{ uri: `${config.apiBaseUrl}/mushaf/pages/1.jpg` }} resizeMode="cover" style={styles.scanThumbnail} />
              ) : (
                <>
                  <Text style={[styles.thumbnailArabic, { color: '#342b1b' }]}>الْحَمْدُ لِلَّهِ</Text>
                  <Text style={styles.thumbnailPage}>{choice.page}</Text>
                </>
              )}
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.cardTitle, { color: j.ink }]}>{choice.title}</Text>
              <Text style={[styles.subtitle, { color: j.muted }]}>{choice.subtitle}</Text>
            </View>
            <Text style={{ color: j.goldText, fontSize: 18 }}>{selected ? '✓' : ''}</Text>
          </Pressable>
        );
      })}
      <Text style={[styles.note, { color: j.muted }]}>
        Scanned edition availability depends on locally imported page images. Typeset Uthmani remains selectable and supports word interactions.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: 20, gap: 16 },
  title: { fontFamily: font.uiMedium, fontSize: 23 },
  intro: { fontFamily: font.ui, fontSize: 14 },
  card: { minHeight: 112, borderWidth: 1.5, borderRadius: 16, padding: 12, gap: 14, alignItems: 'center', flexDirection: 'row' },
  thumbnail: { width: 64, height: 88, alignItems: 'center', justifyContent: 'center', borderRadius: 6, borderWidth: 1, borderColor: '#c7b995' },
  thumbnailArabic: { fontSize: 10, textAlign: 'center' },
  thumbnailPage: { position: 'absolute', bottom: 4, fontSize: 9, color: '#66583d' },
  scanThumbnail: { width: '100%', height: '100%', borderRadius: 6 },
  cardTitle: { fontFamily: font.uiMedium, fontSize: 16 },
  subtitle: { fontFamily: font.ui, fontSize: 12 },
  note: { fontFamily: font.ui, fontSize: 12, lineHeight: 18, marginTop: 4 },
});
