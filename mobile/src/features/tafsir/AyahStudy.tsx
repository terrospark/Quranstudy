import { router } from 'expo-router';
import { memo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useTafsir } from '../../api/tafsir';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useTafsirReading } from '../../state/tafsirReading';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { Shimmer } from '../../ui/Shimmer';
import { TafsirText } from './TafsirText';
import { readingStyleColors, type TafsirReadingStyle } from '../../theme/readingStyles';

type Tab = 'translation' | 'tafsir';

const openSheet = (key: string, level: 'simple' | 'moderate') =>
  router.push(`/reader/tafsir?key=${key}&level=${level}` as never);

/** Simple tafsir under one ayah. Mounted only once the Tafsir tab is chosen, so nothing fetches before. */
function InlineTafsir({
  verseKey,
  readerStyle,
  translationScale = 1,
}: {
  verseKey: string;
  readerStyle: TafsirReadingStyle;
  translationScale?: number;
}) {
  const j = useJariya();
  const language = useTafsirReading((state) => state.language);
  const { data, error, refetch } = useTafsir('simple', verseKey, true, language);
  if (error && !data) {
    return (
      <Pressable accessibilityRole="button" onPress={(event) => { event.stopPropagation(); void refetch(); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.soft }]}>
          {copy.errorTafsir} · <Text style={{ color: j.goldText }}>{copy.retry}</Text>
        </Text>
      </Pressable>
    );
  }
  if (!data) {
    return (
      <View style={styles.loading} testID={`tafsir-loading-${verseKey}`}>
        <Shimmer width="100%" height={14} />
        <Shimmer width={180} height={14} />
      </View>
    );
  }
  const first = data.covers[0] ?? verseKey;
  if (first !== verseKey) {
    // The passage is shown once, on the first ayah it explains.
    return (
        <Pressable accessibilityRole="link" onPress={(event) => { event.stopPropagation(); openSheet(first, 'simple'); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.goldText }]}>{copy.tafsirExplainedWith(first)}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.inline}>
      {data.source ? (
        <Text accessibilityElementsHidden style={[styles.inlineSource, { color: j.muted }]}>
          {data.source}
        </Text>
      ) : null}
      {data.html ? (
        <TafsirText html={data.html} size={15.5 * translationScale} language={language} {...(readerStyle === 'classic' ? {} : { style: readerStyle })} />
      ) : (
        <Text style={[styles.linkText, { color: j.soft }]}>{copy.tafsirEmpty}</Text>
      )}
      <Pressable accessibilityRole="link" onPress={(event) => { event.stopPropagation(); openSheet(verseKey, 'moderate'); }} style={styles.link}>
        <Text style={[styles.linkText, { color: j.goldText }]}>{copy.tafsirReadMore}</Text>
      </Pressable>
    </View>
  );
}

interface Props {
  verseKey: string;
  translations: { id: number; text: string }[];
  translationScale?: number;
  readerStyle?: TafsirReadingStyle;
}

/** Under an ayah: its translation, or (on the second tab) a simple tafsir. The choice is not kept. */
export const AyahStudy = memo(function AyahStudy({
  verseKey,
  translations,
  translationScale = 1,
  readerStyle = 'classic',
}: Props) {
  const j = useJariya();
  const translationColors = readingStyleColors(readerStyle, j);
  const [tab, setTab] = useState<Tab>('translation');
  const choose = (t: Tab) => {
    if (t === tab) return;
    void haptics.select();
    setTab(t);
  };
  const tabButton = (t: Tab, label: string) => {
    const on = tab === t;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected: on }}
        onPress={(event) => { event.stopPropagation(); choose(t); }}
        style={styles.tab}
      >
        <Text style={[styles.tabText, { color: readerStyle === 'classic' ? (on ? j.ink : j.muted) : translationColors.text, opacity: readerStyle === 'classic' || on ? 1 : 0.6, borderBottomColor: on ? j.goldText : 'transparent' }]}>
          {label}
        </Text>
      </Pressable>
    );
  };
  return (
    <View>
      <View accessibilityRole="tablist" accessibilityLabel={copy.tafsirTabs} style={styles.tabs}>
        {tabButton('translation', copy.translationTab)}
        {tabButton('tafsir', copy.tafsir)}
      </View>
      {tab === 'translation' ? (
        translations.map((t) => (
          <Text
            key={t.id}
            style={[
              styles.translation,
              {
                color: readerStyle === 'classic' ? j.soft : translationColors.text,
                fontSize: 14.5 * translationScale,
                lineHeight: 22 * translationScale,
              },
            ]}
          >
            {t.text}
          </Text>
        ))
      ) : (
        <InlineTafsir verseKey={verseKey} readerStyle={readerStyle} translationScale={translationScale} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: 16, marginTop: 2 },
  tab: { minHeight: 44, justifyContent: 'center' },
  tabText: { fontFamily: font.uiMedium, fontSize: 13, paddingBottom: 3, borderBottomWidth: 1.5 },
  translation: { fontFamily: 'Inter-Regular', fontSize: 14.5, lineHeight: 22 },
  inline: { gap: 6, paddingTop: 2 },
  inlineSource: { fontFamily: font.uiSemiBold, fontSize: 11.5, letterSpacing: 0.3 },
  loading: { gap: 8, paddingVertical: 4 },
  link: { minHeight: 44, justifyContent: 'center' },
  linkText: { fontFamily: font.uiMedium, fontSize: 14 },
});
