import { useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Switch, View } from 'react-native';

import { allowMobileData, cancelDownloads, downloadAll } from '../../../audio/downloads/queue';
import { useDownloads } from '../../../audio/downloads/store';
import { refKey, type DownloadRef } from '../../../audio/downloads/manifest';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { downloadText } from './downloadText';
import { DownloadBar } from './DownloadBar';
import { formatSize, reciterLine, reciterSummary, surahBeads } from './downloadState';
import { SurahBeads } from './SurahBeads';

const CHAPTERS = 114;

/** In the reciter picker, under the current reciter: what of this recording is on the phone, and the controls. */
export function ReciterDownloads({ reciter }: { reciter: DownloadRef }) {
  const j = useJariya();
  const manifests = useDownloads((s) => s.manifests);
  const pending = useDownloads((s) => s.pending);
  const active = useDownloads((s) => s.active);
  const waiting = useDownloads((s) => s.waiting);
  const failed = useDownloads((s) => s.failed);
  const allowCellular = useDownloads((s) => s.allowCellular);
  const summary = reciterSummary({ manifests, pending, active, waiting, failed }, reciter);
  const mine = active?.key === refKey(reciter) ? active : null;
  const beads = surahBeads({ manifests, pending, active, waiting, failed }, reciter);
  const moving = summary.queued > 0 && !waiting;
  const [asking, setAsking] = useState(false);

  let status: string | null = null;
  if (summary.queued > 0) {
    if (waiting === 'wifi') status = downloadText.waitingWifi;
    else if (waiting === 'offline') status = downloadText.waitingOffline;
    else if (mine && mine.bytesTotal > 0) status = downloadText.downloadingOf(formatSize(mine.bytes), formatSize(mine.bytesTotal));
    else status = downloadText.downloading(Math.floor((mine?.fraction ?? 0) * 100));
  } else if (summary.failed > 0) {
    status = downloadText.reciterFailed(summary.failed);
  }

  const press = (fn: () => unknown) => () => {
    void haptics.select();
    void fn();
  };

  return (
    <Glass radius={22} style={styles.card} testID="reciter-downloads">
      <View style={styles.head}>
        <View style={[styles.badge, { backgroundColor: j.tintFill }]}>
          <Icon name={summary.count >= CHAPTERS ? 'check' : 'download'} color={j.tintInk} size={18} />
        </View>
        <View style={styles.lines}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: j.ink }]}>
            {reciterLine(summary)}
          </Text>
          {status ? (
            // Spoken when it changes kind (waiting, failed), not at every percent.
            <Text accessibilityLiveRegion={moving ? 'none' : 'polite'} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.muted }]}>
              {status}
            </Text>
          ) : null}
        </View>
      </View>
      {moving ? <DownloadBar testID="downloads-progress" fraction={mine?.fraction ?? 0} label={status ?? ''} /> : null}
      <SurahBeads beads={beads} label={downloadText.mapLabel(summary.count)} />
      {asking ? (
        <View style={styles.ask}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, { color: j.ink }]}>
            {downloadText.removeAllAsk(formatSize(summary.bytes))}
          </Text>
          <View style={styles.buttons}>
            <Chip
              testID="downloads-remove-yes"
              label={downloadText.removeAllYes}
              filled
              onPress={press(() => {
                setAsking(false);
                return useDownloads.getState().removeReciter(reciter);
              })}
            />
            <Chip testID="downloads-remove-keep" label={downloadText.removeAllKeep} onPress={press(() => setAsking(false))} />
          </View>
        </View>
      ) : (
        <View style={styles.buttons}>
          {summary.queued > 0 ? (
            <Chip testID="downloads-cancel" label={downloadText.cancel} onPress={press(() => cancelDownloads(reciter))} />
          ) : summary.count < CHAPTERS ? (
            <Chip testID="downloads-all" label={downloadText.downloadAll} filled onPress={press(() => downloadAll(reciter))} />
          ) : null}
          {summary.count > 0 ? (
            <Chip
              testID="downloads-remove"
              label={downloadText.removeAll}
              onPress={press(() => {
                setAsking(true);
                AccessibilityInfo.announceForAccessibility(downloadText.removeAllAsk(formatSize(summary.bytes)));
              })}
            />
          ) : null}
        </View>
      )}
      <View style={[styles.cellular, { borderTopColor: j.outline }]}>
        <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={styles.cellularText}>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.status, styles.cellularTitle, { color: j.ink }]}>
            {downloadText.allowCellular}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.muted }]}>
            {downloadText.cellularHint}
          </Text>
        </View>
        <Switch
          testID="downloads-cellular"
          accessibilityRole="switch"
          accessibilityLabel={downloadText.allowCellular}
          accessibilityHint={downloadText.cellularHint}
          accessibilityState={{ checked: allowCellular }}
          value={allowCellular}
          onValueChange={(v) => {
            void haptics.select();
            allowMobileData(v);
          }}
          trackColor={{ true: j.accent, false: j.outline }}
        />
      </View>
    </Glass>
  );
}

function Chip({ label, onPress, testID, filled }: { label: string; onPress: () => void; testID: string; filled?: boolean }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.chip, filled ? { backgroundColor: j.accent } : { borderWidth: 1, borderColor: j.outline }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.chipText, { color: filled ? j.buttonInk : j.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 4, gap: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  lines: { flex: 1, gap: 2 },
  line: { fontFamily: 'Inter-Medium', fontSize: 15, lineHeight: 20 },
  status: { fontFamily: 'Inter-Regular', fontSize: 13, lineHeight: 18 },
  ask: { gap: 8 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16, justifyContent: 'center' },
  chipText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  cellular: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  cellularText: { flex: 1, gap: 1 },
  cellularTitle: { fontFamily: 'Inter-Medium', fontSize: 14 },
  hint: { fontFamily: 'Inter-Regular', fontSize: 12, lineHeight: 16 },
});
