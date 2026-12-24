import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { useChapters, useVerses } from '../../../api/queries';
import type { Verse } from '../../../api/types';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { haptics } from '../../../haptics';
import { quranLtr } from '../../../ui/quranDirection';
import { useReaderPosition } from '../../../state/readerPosition';
import { useReaderSettings } from '../../reader/readerSettings';
import { translationForDisplay } from '../../reader/VerseTile';
import {
  ayahNotification, chapterFromPath, fittingMeaning, sendAyahOfDayTest, useAyahOfDay, type AyahNotification,
} from '../ayahOfDay';
import { dailyText } from '../dailyText';

const meaningOf = (v: Verse) => translationForDisplay(v.translations[0]?.text ?? '');

/**
 * A sample notification built the way the real one is: an ayah from the surah being read, under the
 * person's current choices. The Arabic is the verse's own fetched text, passed through unchanged.
 */
export function useSampleNotification(): { notification: AyahNotification | null; arabic: string; loading: boolean } {
  const chapter = chapterFromPath(useReaderPosition((s) => s.lastReaderPath));
  const translationId = useReaderSettings((s) => s.translationId);
  const verses = useVerses(chapter, translationId);
  const surahName = useChapters().data?.find((c) => c.id === chapter)?.nameSimple ?? '';
  const hideOnLock = useAyahOfDay((s) => s.hideOnLock);
  const showRef = useAyahOfDay((s) => s.showRef);
  // The day's reflection always goes as its translation only.
  const show = useAyahOfDay((s) => (s.source === 'reflection' ? 'meaning' : s.show));
  const sound = useAyahOfDay((s) => s.sound);
  const opens = useAyahOfDay((s) => s.opens);
  const shortOnly = useAyahOfDay((s) => s.shortOnly);
  const list = verses.data ?? [];
  // The first ayah that could really be sent; with none short enough, the first with a meaning at all.
  const verse = list.find((v) => fittingMeaning(v, meaningOf, shortOnly) !== null) ?? list.find((v) => fittingMeaning(v, meaningOf, false) !== null);
  if (!verse) return { notification: null, arabic: '', loading: verses.isLoading };
  const notification = ayahNotification({
    verse,
    meaning: meaningOf(verse).trim(),
    surahName,
    options: { hideOnLock, showRef, show, sound, opens },
  });
  return { notification, arabic: (verse.textUthmani ?? '').trim(), loading: false };
}

/** The notification as it will appear, with a button that sends it for real a few seconds later. */
export function NotificationPreview() {
  const j = useJariya();
  const { notification, arabic, loading } = useSampleNotification();
  const show = useAyahOfDay((s) => (s.source === 'reflection' ? 'meaning' : s.show));
  const hideOnLock = useAyahOfDay((s) => s.hideOnLock);
  const [result, setResult] = useState<'sent' | 'refused' | null>(null);
  const test = async () => {
    if (!notification) return;
    void haptics.tick();
    setResult((await sendAyahOfDayTest(notification)) ? 'sent' : 'refused');
  };
  const note = hideOnLock ? dailyText.noteHidden : show === 'meaning' ? dailyText.noteText : dailyText.noteArabic;
  const lines = notification ? notification.body.split('\n') : [];
  return (
    <View style={styles.block}>
      <View style={styles.head}>
        <Text style={[styles.heading, { color: j.soft }]}>{dailyText.previewHeading}</Text>
        <Pressable
          testID="daily-ayah-test"
          accessibilityRole="button"
          accessibilityLabel={dailyText.sendTest}
          accessibilityState={{ disabled: !notification }}
          disabled={!notification}
          onPress={() => void test()}
          style={styles.testButton}
        >
          <Text style={[styles.testText, { color: notification ? j.accent : j.muted }]}>{dailyText.sendTest}</Text>
        </Pressable>
      </View>
      <View testID="daily-ayah-preview" style={[styles.card, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
        <View style={styles.cardTop}>
          <View style={[styles.appIcon, { backgroundColor: j.buttonFill }]}>
            <Text style={[styles.appIconText, { color: j.buttonInk }]}>J</Text>
          </View>
          <Text numberOfLines={1} style={[styles.title, { color: j.ink }]}>{notification?.title ?? dailyText.previewApp}</Text>
          <Text style={[styles.now, { color: j.muted }]}>{dailyText.previewNow}</Text>
        </View>
        {notification ? (
          lines.map((line, i) =>
            line === arabic && arabic ? (
              <Text key={i} testID="daily-ayah-preview-arabic" accessibilityLanguage="ar" style={[styles.arabic, { color: j.ink }]}>
                {line}
              </Text>
            ) : (
              <Text key={i} style={[styles.body, { color: j.ink }]}>{line}</Text>
            ),
          )
        ) : loading ? (
          <ActivityIndicator accessibilityLabel={dailyText.previewLoading} color={j.accent} />
        ) : null}
      </View>
      <Text style={[styles.note, { color: j.muted }]}>
        {result === 'sent' ? dailyText.testSent : result === 'refused' ? dailyText.testRefused : note}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 8, marginHorizontal: 20 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { fontFamily: font.uiSemiBold, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', flexShrink: 1 },
  testButton: { minHeight: 44, justifyContent: 'center' },
  testText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  card: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  appIcon: { width: 20, height: 20, borderRadius: 5, alignItems: 'center', justifyContent: 'center' },
  appIconText: { fontFamily: font.uiSemiBold, fontSize: 12 },
  title: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 14 },
  now: { fontFamily: font.ui, fontSize: 13 },
  // The phone shows the Arabic in its own type, so the sample does too.
  arabic: { ...quranLtr, fontSize: 18, lineHeight: 30, textAlign: 'right', writingDirection: 'rtl' },
  body: { fontFamily: font.ui, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: font.ui, fontSize: 13, lineHeight: 18 },
});
