import { router } from '../../navigation/router';
import { memo, useCallback, useEffect } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { haptics } from '../../haptics';
import { MAX_FONT_SCALE } from '../../theme/type';
import { copy } from '../../copy';
import { t } from '../../i18n/store';
import { sheet } from './sheetStyles';
import { offlineText } from './text/readerWords';
import { countSavedPages, downloadQuranNow, QURAN_PAGES, stopQuranDownload, useQuranDownload } from '../../quran/download';
import {
  JUZ_PAGE_RANGES,
  isQcfJuzCached,
  useOfflineMushaf,
  type BatchTask,
  type JuzPageRange,
} from './qcfFont';

/** "Juz 3: 4 / 20": what is being downloaded and how far it is. */
function downloadingLine(task: BatchTask, done: number, total: number): string {
  if (task === 'all') return offlineText('downloadingAll', { done, total });
  if (task === null) return offlineText('downloading', { done, total });
  return offlineText('downloadingJuz', { n: task, done, total });
}

/** The saved text: how much is here, what it is waiting for, and the one button that applies. */
function QuranTextCard() {
  const j = useJariya();
  const { saved, status } = useQuranDownload();
  useEffect(countSavedPages, []);
  const complete = saved >= QURAN_PAGES;
  const running = status === 'running' && !complete;
  const waiting = complete ? null
    : status === 'waitingForWifi' ? offlineText('textWifi')
    : status === 'offline' ? offlineText('textOffline')
    : status === 'paused' ? offlineText('textPaused')
    : null;
  return (
    <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
      <View style={styles.cardHeader}>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
          {offlineText('text')}
        </Text>
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardSubtitle, { color: j.muted }]}>
          {complete ? offlineText('textReady') : offlineText('textSome', { n: saved })}
        </Text>
        {waiting && (
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardSubtitle, { color: j.muted }]}>{waiting}</Text>
        )}
      </View>
      <View style={[styles.progressTrack, { backgroundColor: j.ringTrack }]}>
        <View style={[styles.progressBar, { width: `${Math.round((saved / QURAN_PAGES) * 100)}%`, backgroundColor: j.accent }]} />
      </View>
      {running ? (
        <View style={styles.downloadingRow}>
          <ActivityIndicator size="small" color={j.accent} />
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.downloadingText, { color: j.ink }]}>
            {offlineText('textRunning')}
          </Text>
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => void stopQuranDownload()} style={styles.cancelBtn}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: 'Inter-SemiBold' }}>
              {copy.cancel}
            </Text>
          </Pressable>
        </View>
      ) : !complete && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void haptics.tick();
            void downloadQuranNow();
          }}
          style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryBtnText, { color: j.buttonInk }]}>
            {offlineText('textNow')}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * What of the Quran is kept on the phone: its text, which is fetched by itself, and the page
 * fonts of the Madinah Mushaf (about 125 MB), which are fetched whole or by juz when asked for.
 */
export const OfflineMushafSheet = memo(function OfflineMushafSheet() {
  const j = useJariya();
  const {
    stats,
    isDownloading,
    total,
    completed,
    task,
    downloadAll,
    downloadJuz,
    cancel,
    clearCache,
  } = useOfflineMushaf();

  const handleDownloadAll = useCallback(() => {
    void haptics.tick();
    void downloadAll();
  }, [downloadAll]);

  const handleDownloadJuz = useCallback((juzNumber: number) => {
    void haptics.tick();
    void downloadJuz(juzNumber);
  }, [downloadJuz]);

  const savedText = useQuranDownload((s) => s.saved);

  const handleClear = useCallback(() => {
    void haptics.warn();
    if (Platform.OS === 'web') {
      void clearCache();
      return;
    }
    const clearAll = async () => {
      // Stopped first, or the download would put back what is being removed.
      await stopQuranDownload();
      await clearCache();
      countSavedPages();
    };
    confirmAction({
      title: offlineText('clearTitle'),
      body: offlineText('clearBody'),
      cancel: copy.cancel,
      confirm: offlineText('clear'),
      destructive: true,
      onConfirm: () => void clearAll(),
    });
  }, [clearCache]);

  const progressFraction = total > 0 ? Math.min(1, completed / total) : stats.percent / 100;

  const renderJuzRow = (item: JuzPageRange, isLast: boolean) => {
    const ready = isQcfJuzCached(item.juz);
    return (
      <View
        key={`juz-${item.juz}`}
        style={[
          styles.juzRow,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: j.glassEdge },
        ]}
      >
        <View style={styles.juzMeta}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzTitle, { color: j.ink }]}>
            {copy.targetJuz(item.juz)}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzSubtitle, { color: j.muted }]}>
            {offlineText('pages', { from: item.startPage, to: item.endPage, n: item.pageCount })}
          </Text>
        </View>
        {ready ? (
          <View style={[styles.badgeReady, { backgroundColor: `${j.accent}1A` }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.badgeReadyText, { color: j.accent }]}>
              {`✓ ${t('listenScreen.ready')}`}
            </Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={offlineText('downloadJuz', { n: item.juz })}
            disabled={isDownloading}
            onPress={() => handleDownloadJuz(item.juz)}
            style={[
              styles.juzDownloadBtn,
              { borderColor: j.outline, backgroundColor: j.bg, opacity: isDownloading ? 0.5 : 1 },
            ]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzDownloadText, { color: j.ink }]}>
              {t('readerDock.download')}
            </Text>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      {/* Sheet Header */}
      <View style={styles.titleRow}>
        <Text accessibilityRole="header" style={[sheet.heading, { color: j.ink }]}>
          {t('settingsScreen.offlineMushaf')}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={copy.readerClose}
          onPress={() => {
            void haptics.select();
            if (router.canGoBack()) router.back();
          }}
          hitSlop={8}
          style={[styles.donePill, { borderColor: j.outline, backgroundColor: j.surface }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneText, { color: j.ink }]}>
            {copy.done}
          </Text>
        </Pressable>
      </View>

      {Platform.OS !== 'web' && <QuranTextCard />}

      {/* Page fonts */}
      <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <View style={styles.cardHeader}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
            {offlineText('fonts')}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardSubtitle, { color: j.muted }]}>
            {stats.isComplete
              ? offlineText('allReady', { mb: stats.totalSizeMb })
              : offlineText('someReady', { n: stats.downloadedCount, mb: stats.totalSizeMb })}
          </Text>
          {!stats.isComplete && (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardSubtitle, { color: j.muted }]}>
              {offlineText('fontsSize')}
            </Text>
          )}
        </View>

        {/* Progress Bar */}
        <View style={[styles.progressTrack, { backgroundColor: j.ringTrack }]}>
          <View
            style={[
              styles.progressBar,
              { width: `${Math.round(progressFraction * 100)}%`, backgroundColor: j.accent },
            ]}
          />
        </View>

        {/* Batch Status / Primary Action */}
        {isDownloading ? (
          <View style={styles.downloadingRow}>
            <ActivityIndicator size="small" color={j.accent} />
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.downloadingText, { color: j.ink }]}>
              {downloadingLine(task, completed, total)}
            </Text>
            <Pressable accessibilityRole="button" onPress={cancel} style={styles.cancelBtn}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: 'Inter-SemiBold' }}>
                {copy.cancel}
              </Text>
            </Pressable>
          </View>
        ) : stats.isComplete ? (
          <View style={styles.completeRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.completeText, { color: j.accent }]}>
              {`✓ ${offlineText('complete')}`}
            </Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={offlineText('downloadFull')}
            onPress={handleDownloadAll}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryBtnText, { color: j.buttonInk }]}>
              {stats.downloadedCount > 0 ? offlineText('downloadRest') : offlineText('downloadFullPages')}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Per-Juz Breakdown Header */}
      <Text style={[sheet.label, { color: j.muted }]}>{offlineText('byJuz')}</Text>

      {/* Juz List inside the single ScrollView so formSheet never overlaps headers */}
      <View style={[styles.juzCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        {JUZ_PAGE_RANGES.map((item, idx) => renderJuzRow(item, idx === JUZ_PAGE_RANGES.length - 1))}
      </View>

      {(stats.downloadedCount > 0 || savedText > 0) && (
        <View style={styles.footerWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={offlineText('clearCache')}
            onPress={handleClear}
            style={styles.clearBtn}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.clearBtnText, { color: j.muted }]}>
              {offlineText('clearCache')}
            </Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  donePill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  doneText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 13,
  },
  card: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  cardHeader: { gap: 4 },
  cardTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 18 },
  cardSubtitle: { fontFamily: 'Inter-Regular', fontSize: 13 },
  progressTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressBar: { height: '100%', borderRadius: 3 },
  downloadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4,
  },
  downloadingText: { flex: 1, fontFamily: 'Inter-Medium', fontSize: 13 },
  cancelBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  completeRow: { paddingTop: 4 },
  completeText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  primaryBtn: {
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  juzCard: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 14,
  },
  juzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    gap: 12,
  },
  juzMeta: { flex: 1, gap: 2 },
  juzTitle: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  juzSubtitle: { fontFamily: 'Inter-Regular', fontSize: 12 },
  badgeReady: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeReadyText: { fontFamily: 'Inter-SemiBold', fontSize: 12 },
  juzDownloadBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  juzDownloadText: { fontFamily: 'Inter-Medium', fontSize: 13 },
  footerWrap: { paddingVertical: 12, alignItems: 'center' },
  clearBtn: { padding: 8 },
  clearBtnText: { fontFamily: 'Inter-Regular', fontSize: 13, textDecorationLine: 'underline' },
});
