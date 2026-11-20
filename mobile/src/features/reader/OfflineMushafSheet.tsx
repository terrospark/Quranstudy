import { memo, useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { haptics } from '../../haptics';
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
    Alert.alert(
      'Clear Offline Fonts',
      'This will remove all downloaded Mushaf font files from disk. The reader will fall back to bundled UthmanicHafs and re-download page fonts on demand.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear', style: 'destructive', onPress: () => void clearCache() },
      ],
    );
  }, [clearCache]);

  const progressFraction = total > 0 ? Math.min(1, completed / total) : stats.percent / 100;

  const renderJuzItem = useCallback(({ item }: { item: JuzPageRange }) => {
    const ready = isQcfJuzCached(item.juz);
    return (
      <View style={[styles.juzRow, { borderBottomColor: j.glassEdge }]}>
        <View style={styles.juzMeta}>
          <Text style={[styles.juzTitle, { color: j.ink }]}>{`Juz ${item.juz}`}</Text>
          <Text style={[styles.juzSubtitle, { color: j.muted }]}>
            {`Pages ${item.startPage}–${item.endPage} (${item.pageCount} pages)`}
          </Text>
        </View>
        {ready ? (
          <View style={[styles.badgeReady, { backgroundColor: `${j.accent}1A` }]}>
            <Text style={[styles.badgeReadyText, { color: j.accent }]}>✓ Ready</Text>
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Download Juz ${item.juz}`}
            disabled={isDownloading}
            onPress={() => handleDownloadJuz(item.juz)}
            style={[
              styles.juzDownloadBtn,
              { borderColor: j.outline, opacity: isDownloading ? 0.5 : 1 },
            ]}
          >
            <Text style={[styles.juzDownloadText, { color: j.ink }]}>Download</Text>
          </Pressable>
        )}
      </View>
    );
  }, [handleDownloadJuz, isDownloading, j]);

  return (
    <View style={[styles.root, { backgroundColor: j.bg }]}>
      {/* Overview Card */}
      <View style={[styles.card, { backgroundColor: j.surface, borderColor: j.outline }]}>
        <View style={styles.cardHeader}>
          <Text style={[styles.cardTitle, { color: j.ink }]}>Madinah Mushaf Fonts</Text>
          <Text style={[styles.cardSubtitle, { color: j.muted }]}>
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
            <Text style={[styles.downloadingText, { color: j.ink }]}>
              {`${currentTaskName ?? 'Downloading'}: ${completed} / ${total}`}
            </Text>
            <Pressable accessibilityRole="button" onPress={cancel} style={styles.cancelBtn}>
              <Text style={{ color: j.muted, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          </View>
        ) : stats.isComplete ? (
          <View style={styles.completeRow}>
            <Text style={[styles.completeText, { color: j.accent }]}>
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
            <Text style={[styles.primaryBtnText, { color: j.buttonInk }]}>
              {stats.downloadedCount > 0 ? 'Download Remaining Pages' : 'Download Full Mushaf (604 Pages)'}
            </Text>
          </Pressable>
        )}
      </View>

      {/* Per-Juz Breakdown Header */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: j.muted }]}>DOWNLOAD BY JUZ (PARAH)</Text>
      </View>

      {/* Juz List */}
      <FlatList
        data={JUZ_PAGE_RANGES}
        keyExtractor={(item) => `juz-${item.juz}`}
        renderItem={renderJuzItem}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          stats.downloadedCount > 0 ? (
            <View style={styles.footerWrap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear Font Cache"
                onPress={handleClear}
                style={styles.clearBtn}
              >
                <Text style={[styles.clearBtnText, { color: j.muted }]}>Clear Font Cache</Text>
              </Pressable>
            </View>
          ) : undefined
        }
      />
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, paddingTop: 16 },
  card: {
    padding: 18,
    borderRadius: 16,
    borderWidth: 1,
    gap: 12,
    marginBottom: 16,
  },
  cardHeader: { gap: 4 },
  cardTitle: { fontFamily: 'Inter-SemiBold', fontSize: 18 },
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
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  sectionHeader: { paddingVertical: 8, paddingHorizontal: 4 },
  sectionTitle: { fontFamily: 'Inter-SemiBold', fontSize: 12, letterSpacing: 0.8 },
  listContent: { paddingBottom: 32 },
  juzRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  juzMeta: { gap: 2 },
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
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  juzDownloadText: { fontFamily: 'Inter-Medium', fontSize: 13 },
  footerWrap: { paddingVertical: 24, alignItems: 'center' },
  clearBtn: { padding: 8 },
  clearBtnText: { fontFamily: 'Inter-Regular', fontSize: 13, textDecorationLine: 'underline' },
});
