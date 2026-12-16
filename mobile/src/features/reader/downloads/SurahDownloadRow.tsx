import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { downloadSurah } from '../../../audio/downloads/queue';
import { useDownloads } from '../../../audio/downloads/store';
import type { DownloadRef } from '../../../audio/downloads/manifest';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Icon } from '../../../ui/icons';
import { sheet } from '../sheetStyles';
import { DownloadBar } from './DownloadBar';
import { downloadText } from './downloadText';
import { keptForBasmala, surahRow, surahRowLine } from './downloadState';

/** Under the reciter in the Listen sheet: download this surah, its progress, or what is on the phone. */
export function SurahDownloadRow({ reciter, chapter }: { reciter: DownloadRef; chapter: number }) {
  const j = useJariya();
  const manifests = useDownloads((s) => s.manifests);
  const pending = useDownloads((s) => s.pending);
  const active = useDownloads((s) => s.active);
  const waiting = useDownloads((s) => s.waiting);
  const failed = useDownloads((s) => s.failed);
  const row = surahRow({ manifests, pending, active, waiting, failed }, reciter, chapter);
  const line = surahRowLine(row);
  const canStart = row.kind === 'idle' || row.kind === 'failed' || row.kind === 'stale';
  const busy = row.kind === 'downloading' || row.kind === 'waiting';
  const kept = keptForBasmala({ manifests }, reciter, chapter);
  const removable = (row.kind === 'saved' || row.kind === 'stale') && !kept;

  const start = () => {
    void haptics.select();
    void downloadSurah(reciter, chapter);
  };
  const remove = () => {
    void haptics.select();
    void useDownloads.getState().removeSurah(reciter, chapter);
  };

  return (
    <View testID="surah-download" style={[sheet.row, styles.row, { borderColor: j.outline }]}>
      <Pressable
        testID="surah-download-start"
        accessibilityRole="button"
        accessibilityLabel={kept && !canStart ? `${line}. ${downloadText.keptForBasmala}` : line}
        accessibilityState={{ disabled: !canStart, busy }}
        // Spoken when the row settles, not at every percent.
        accessibilityLiveRegion={row.kind === 'downloading' ? 'none' : 'polite'}
        disabled={!canStart}
        onPress={start}
        style={styles.main}
      >
        {busy ? (
          <ActivityIndicator size="small" color={j.accent} />
        ) : (
          <Icon name={row.kind === 'saved' ? 'check' : 'download'} color={row.kind === 'saved' ? j.gold : j.accent} size={18} />
        )}
        <View style={styles.lines}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.rowText, { color: row.kind === 'failed' ? j.ink : j.muted }]}>
            {line}
          </Text>
          {row.kind === 'downloading' ? (
            <View style={styles.bar}>
              <DownloadBar testID="surah-download-progress" fraction={row.percent / 100} label={line} />
            </View>
          ) : null}
          {kept && !canStart ? (
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.rowText, styles.kept, { color: j.muted }]}>
              {downloadText.keptForBasmala}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {removable ? (
        <Pressable
          testID="surah-download-remove"
          accessibilityRole="button"
          accessibilityLabel={downloadText.removeSurahLabel}
          hitSlop={8}
          onPress={remove}
          style={styles.remove}
        >
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[sheet.rowText, styles.removeText, { color: j.accent }]}>
            {downloadText.remove}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, gap: 12 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  remove: { minHeight: 44, justifyContent: 'center' },
  removeText: { flex: 0, fontFamily: 'Inter-SemiBold' },
  lines: { flex: 1, paddingVertical: 6 },
  kept: { fontSize: 13 },
  bar: { paddingTop: 6 },
});
