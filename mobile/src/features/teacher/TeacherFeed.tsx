import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  useArabicLabPairs,
  useTeacherFeed,
  useUpdateTeacherPrefs,
  type FocusTrackType,
} from '../../api/teacher';
import { copy } from '../../copy';
import { useLanguageCode } from '../../i18n/store';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { ErrorCard } from '../../ui/ErrorCard';
import { Card } from '../../ui/primitives/Card';
import { ComprehensionMushafCard } from './ComprehensionMushafCard';
import { ArabicLabSandbox } from './IrabSwitchboard';
import { downloadFocusPack, isPackFresh, loadCachedFocusPack } from './offlinePack';
import { ReferenceDrawer } from './ReferenceDrawer';

const TRACK_OPTIONS: ReadonlyArray<{ id: FocusTrackType; label: () => string }> = [
  { id: 'prayer_surahs', label: () => copy.teacherTrackPrayer },
  { id: 'juz_amma', label: () => copy.teacherTrackJuzAmma },
  { id: 'hifz_current', label: () => copy.teacherTrackHifz },
  { id: 'daily_portion', label: () => copy.teacherTrackDaily },
];

interface Props {
  learnerId: string | null;
}

/**
 * Unified Classical Arabic Teacher Engine feed for the Learn tab (Q1-Q2 / ADR 0008).
 * Replaces the static lesson list and separate Words/Grammar tiles with:
 * - Focus Track switcher + real coverage + Reference drawer button
 * - Unified due Review banner (only when due > 0)
 * - Live i+1 Next Session hero card
 * - Generalized 604-Page Fading Comprehension Lens card
 * - Sarf Forge root spotlight + Offline Focus Track pack toggle
 */
export function TeacherFeed({ learnerId }: Props) {
  const j = useJariya();
  const feed = useTeacherFeed(learnerId);
  const arabicLab = useArabicLabPairs();
  const uiLang = useLanguageCode();
  const labLang: 'en' | 'ar' | 'ha' = uiLang === 'ar' || uiLang === 'ha' ? uiLang : 'en';
  const updatePrefs = useUpdateTeacherPrefs(learnerId);
  const [refOpen, setRefOpen] = useState(false);
  const [packFresh, setPackFresh] = useState(false);
  const [downloadingPack, setDownloadingPack] = useState(false);

  const activeTrack = feed.data?.prefs.focus_track_type ?? 'prayer_surahs';
  const packTrackId = activeTrack === 'juz_amma' ? 'juz_amma' : 'prayer_surahs';

  useEffect(() => {
    let alive = true;
    void loadCachedFocusPack(packTrackId).then((cached) => {
      if (alive) setPackFresh(isPackFresh(cached?.syncedAt));
    });
    return () => {
      alive = false;
    };
  }, [packTrackId]);

  const handleDownloadPack = async () => {
    if (downloadingPack) return;
    setDownloadingPack(true);
    try {
      await downloadFocusPack(packTrackId);
      setPackFresh(true);
    } finally {
      setDownloadingPack(false);
    }
  };

  if (feed.error && !feed.data) {
    return (
      <View style={styles.pad}>
        <ErrorCard error={feed.error} onRetry={() => void feed.refetch()} />
      </View>
    );
  }

  const data = feed.data;
  const isIntuitive = data?.terminologyMode === 'intuitive';

  return (
    <View style={styles.stack} testID="teacher-feed">
      {/* Focus Track pills + Reference drawer trigger */}
      <View style={styles.topRow}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.trackRow}>
          {TRACK_OPTIONS.map((t) => {
            const active = activeTrack === t.id;
            return (
              <Pressable
                key={t.id}
                accessibilityRole="button"
                onPress={() => {
                  void haptics.select();
                  updatePrefs.mutate({ focusTrackType: t.id });
                }}
                style={[
                  styles.trackPill,
                  {
                    backgroundColor: active ? j.buttonFill : j.surface,
                    borderColor: active ? j.buttonFill : j.outline,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={MAX_FONT_SCALE}
                  style={[styles.trackLabel, { color: active ? j.buttonInk : j.ink }]}
                >
                  {t.label()}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void haptics.tick();
            setRefOpen(true);
          }}
          style={[styles.refBtn, { borderColor: j.outline, backgroundColor: j.surface }]}
          testID="teacher-reference-button"
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.refBtnText, { color: j.ink }]}>
            {copy.teacherReference}
          </Text>
        </Pressable>
      </View>

      {/* Unified Review due row (only when due > 0) */}
      {data && data.dueCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/practice/length?mode=review' as never)}
          style={[styles.dueBanner, { backgroundColor: j.card, borderColor: j.goldBadge }]}
          testID="teacher-due-banner"
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.dueText, { color: j.ink }]}>
            {copy.dueCount(data.dueCount)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.dueSub, { color: j.goldText }]}>
            {copy.reviewAndStrengthen}
          </Text>
        </Pressable>
      ) : null}

      {/* Hero Next i+1 Session card */}
      {data?.nextTarget ? (
        <Card style={[styles.hero, { borderColor: j.goldBadge, borderWidth: 1 }]} testID="teacher-next-card">
          <View style={styles.heroHeader}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: j.goldText }]}>
              {copy.teacherNextSession}
            </Text>
            {data.coverage.totalTokens > 0 ? (
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.covText, { color: j.soft }]}>
                {data.coverage.percent}%
              </Text>
            ) : null}
          </View>
          <Text
            accessibilityLanguage="ar"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={[styles.heroArabic, { color: j.ink }]}
          >
            {data.nextTarget.arabicLabel}
          </Text>
          {data.nextTarget.gloss ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.heroGloss, { color: j.soft }]}>
              {data.nextTarget.gloss}
            </Text>
          ) : null}
          {data.nextTarget.corpusOccurrences > 0 ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.occText, { color: j.muted }]}>
              {data.nextTarget.corpusOccurrences}×
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void haptics.select();
              router.push('/practice/teacher-session' as never);
            }}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryBtnText, { color: j.buttonInk }]}>
              {copy.teacherStartSession}
            </Text>
          </Pressable>
        </Card>
      ) : null}

      {/* Generalized 604-Page Comprehension Lens card */}
      <View style={styles.pad}>
        <ComprehensionMushafCard learnerId={learnerId} pageNumber={1} />
      </View>

      {/* Clearly badged non-Quranic Arabic Lab vowel-flip sandbox */}
      {arabicLab.data?.pairs[0] ? (
        <View style={styles.pad}>
          <ArabicLabSandbox pair={arabicLab.data.pairs[0]} lang={labLang} />
        </View>
      ) : null}

      {/* Sarf Forge spotlight + Offline Focus Track pack */}
      <View style={styles.actionsRow}>
        {data?.spotlightRoot ? (
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.push(`/practice/sarf?root=${encodeURIComponent(data.spotlightRoot!)}` as never)
            }
            style={[styles.actionTile, { backgroundColor: j.card, borderColor: j.outline }]}
            testID="teacher-sarf-tile"
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileTitle, { color: j.ink }]}>
              {isIntuitive ? copy.teacherSarfForge : copy.teacherSarfForgeClassical}
            </Text>
            <Text
              accessibilityLanguage="ar"
              maxFontSizeMultiplier={MAX_FONT_SCALE}
              style={[styles.tileArabic, { color: j.goldText }]}
            >
              {Array.from(data.spotlightRoot).join(' ')}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={downloadingPack}
          onPress={() => void handleDownloadPack()}
          style={[styles.actionTile, { backgroundColor: j.card, borderColor: j.outline }]}
          testID="teacher-offline-pack-btn"
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.tileTitle, { color: j.ink }]}>
            {packFresh ? copy.teacherOfflineReady : copy.teacherOfflineDownload}
          </Text>
        </Pressable>
      </View>

      <ReferenceDrawer visible={refOpen} onClose={() => setRefOpen(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  pad: { paddingHorizontal: 20 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20 },
  trackRow: { gap: 8, paddingVertical: 2 },
  trackPill: { minHeight: 44, borderWidth: 1, borderRadius: 22, paddingHorizontal: 14, justifyContent: 'center' },
  trackLabel: { fontSize: 13, fontWeight: '600' },
  refBtn: { minHeight: 44, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, justifyContent: 'center' },
  refBtnText: { fontSize: 13, fontWeight: '600' },
  dueBanner: { marginHorizontal: 20, borderWidth: 1, borderRadius: 14, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 52 },
  dueText: { fontSize: 15, fontWeight: '700' },
  dueSub: { fontSize: 13, fontWeight: '600' },
  hero: { marginHorizontal: 20, padding: 18, gap: 10 },
  heroHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  eyebrow: { fontSize: 13, fontWeight: '700' },
  covText: { fontSize: 13, fontWeight: '600' },
  heroArabic: { fontFamily: 'AmiriQuran', fontSize: 30, lineHeight: 68, writingDirection: 'rtl', textAlign: 'right' },
  heroGloss: { fontSize: 15 },
  occText: { fontSize: 13 },
  primaryBtn: { minHeight: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  primaryBtnText: { fontSize: 15, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', gap: 12, paddingHorizontal: 20 },
  actionTile: { flex: 1, minHeight: 68, borderWidth: 1, borderRadius: 14, padding: 14, justifyContent: 'center', gap: 4 },
  tileTitle: { fontSize: 14, fontWeight: '600' },
  tileArabic: { fontFamily: 'AmiriQuran', fontSize: 20, lineHeight: 45, writingDirection: 'rtl' },
});
