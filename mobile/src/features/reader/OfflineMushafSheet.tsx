import { router } from '../../navigation/router';
import { memo, useCallback } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { confirmAction } from '../../platform/confirm';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { haptics } from '../../haptics';
import { MAX_FONT_SCALE } from '../../theme/type';
import { sheet } from './sheetStyles';
import {
  JUZ_PAGE_RANGES,
  isQcfJuzCached,
  useOfflineMushaf,
  type JuzPageRange,
} from './qcfFont';

/**
 * Offline Mushaf Pack manager.
 * Allows downloading the entire 604-page Madinah Mushaf font pack (~45 MB) or individual
 * Juz packs (~1.5 MB/Juz) for guaranteed zero-network offline reading across all 604 pages.
 */
export const OfflineMushafSheet = memo(function OfflineMushafSheet() {
  const j = useJariya();
  const {
    stats,
    isDownloading,
    total,
    completed,
    currentTaskName,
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

  const handleClear = useCallback(() => {
    void haptics.warn();
    if (Platform.OS === 'web') {
      void clearCache();
      return;
    }
    confirmAction({
      title: 'Clear Offline Fonts',
      body: 'This will remove all downloaded Mushaf font files from disk. The reader will fall back to bundled UthmanicHafs and re-download page fonts on demand.',
      cancel: 'Cancel',
      confirm: 'Clear',
      destructive: true,
      onConfirm: () => void clearCache(),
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
            {`Juz ${item.juz}`}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzSubtitle, { color: j.muted }]}>
            {`Pages ${item.startPage}–${item.endPage} (${item.pageCount} pages)`}
          </Text>
        </View>
        {ready ? (
          <View style={[styles.badgeReady, { backgroundColor: `${j.accent}1A` }]}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.badgeReadyText, { color: j.accent }]}>
              ✓ Ready
            </Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Download Juz ${item.juz}`}
            disabled={isDownloading}
            onPress={() => handleDownloadJuz(item.juz)}
            style={[
              styles.juzDownloadBtn,
              { borderColor: j.outline, backgroundColor: j.bg, opacity: isDownloading ? 0.5 : 1 },
            ]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.juzDownloadText, { color: j.ink }]}>
              Download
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
          Offline Mushaf
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={() => {
            void haptics.select();
            if (router.canGoBack()) router.back();
          }}
          hitSlop={8}
          style={[styles.donePill, { borderColor: j.outline, backgroundColor: j.surface }]}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.doneText, { color: j.ink }]}>
            Done
          </Text>
        </Pressable>
      </View>

      {/* Overview Card */}
      <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <View style={styles.cardHeader}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardTitle, { color: j.ink }]}>
            Madinah Mushaf Fonts
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.cardSubtitle, { color: j.muted }]}>
            {stats.isComplete
              ? `All 604 pages ready for offline reading (~${stats.totalSizeMb} MB)`
              : `${stats.downloadedCount} of 604 pages cached (~${stats.totalSizeMb} MB)`}
          </Text>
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
              {`${currentTaskName ?? 'Downloading'}: ${completed} / ${total}`}
            </Text>
            <Pressable accessibilityRole="button" onPress={cancel} style={styles.cancelBtn}>
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ color: j.muted, fontFamily: 'Inter-SemiBold' }}>
                Cancel
              </Text>
            </Pressable>
          </View>
        ) : stats.isComplete ? (
          <View style={styles.completeRow}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.completeText, { color: j.accent }]}>
              ✓ Complete Mushaf is stored on your device.
            </Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Download full Mushaf"
            onPress={handleDownloadAll}
            style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.primaryBtnText, { color: j.buttonInk }]}>
              {stats.downloadedCount > 0 ? 'Download Remaining Pages' : 'Download Full Mushaf (604 Pages)'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Per-Juz Breakdown Header */}
      <Text style={[sheet.label, { color: j.muted }]}>DOWNLOAD BY JUZ (PARAH)</Text>

      {/* Juz List inside the single ScrollView so formSheet never overlaps headers */}
      <View style={[styles.juzCard, { backgroundColor: j.surface, borderColor: j.outline }]}>
        {JUZ_PAGE_RANGES.map((item, idx) => renderJuzRow(item, idx === JUZ_PAGE_RANGES.length - 1))}
      </View>

      {stats.downloadedCount > 0 && (
        <View style={styles.footerWrap}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear Font Cache"
            onPress={handleClear}
            style={styles.clearBtn}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.clearBtnText, { color: j.muted }]}>
              Clear Font Cache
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
