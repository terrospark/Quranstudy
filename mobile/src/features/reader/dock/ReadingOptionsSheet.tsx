import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useContext } from 'react';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { dockText } from '../text/dock';
import { SCRIM } from './parts';

/** Where the recitation stops by itself. */
export type StopAt = 'page' | 'surah' | 'keep';

export interface MushafDownload {
  state: 'idle' | 'downloading' | 'done';
  /** Size of the page fonts, shown before the download starts. */
  sizeMb?: number;
  /** 0 to 1 while downloading. */
  progress?: number;
  onDownload: () => void;
}

export interface ReadingOptionsSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Each picker row shows its current value and opens the caller's chooser. A row without a handler is left out. */
  reciter?: string;
  onReciter?: () => void;
  translation?: string;
  onTranslation?: () => void;
  wordScript?: string;
  onWordScript?: () => void;
  tafsir?: string;
  onTafsir?: () => void;
  /** Tapping the row steps to the next choice; the caller owns the order. */
  stopAt?: StopAt;
  onCycleStopAt?: () => void;
  dimWhilePlaying?: boolean;
  onToggleDim?: () => void;
  /** The "Keep the Mushaf on your phone" card. Left out without it. */
  download?: MushafDownload;
  onAllSettings?: () => void;
  testID?: string;
}

interface OptionRow {
  key: string;
  label: string;
  value?: string;
  onPress: () => void;
}

function Row({
  label,
  value,
  onPress,
  accent,
  first,
  testID,
}: {
  label: string;
  value?: string;
  onPress: () => void;
  accent?: boolean;
  first?: boolean;
  testID: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: j.cardBorder },
        first && styles.rowFirst,
        pressed && styles.pressed,
      ]}
    >
      <Text maxFontSizeMultiplier={1.4} style={[styles.rowLabel, { color: accent ? j.accent : j.ink }]}>
        {label}
      </Text>
      {value ? (
        <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={[styles.rowValue, { color: j.muted }]}>
          {value}
        </Text>
      ) : null}
      <Icon name="chevron" color={accent ? j.accent : j.muted} size={16} />
    </Pressable>
  );
}

/** The "Reading options" sheet: reciter, translation, word script, tafsir, playback stops, the Mushaf download. */
export function ReadingOptionsSheet({
  visible,
  onClose,
  reciter,
  onReciter,
  translation,
  onTranslation,
  wordScript,
  onWordScript,
  tafsir,
  onTafsir,
  stopAt = 'page',
  onCycleStopAt,
  dimWhilePlaying,
  onToggleDim,
  download,
  onAllSettings,
  testID = 'reading-options',
}: ReadingOptionsSheetProps) {
  const j = useJariya();
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  if (!visible) return null;

  const candidates: (OptionRow | undefined | false)[] = [
    onReciter && { key: 'reciter', label: dockText.reciter, value: reciter, onPress: onReciter },
    onTranslation && { key: 'translation', label: dockText.translation, value: translation, onPress: onTranslation },
    onWordScript && { key: 'word-script', label: dockText.wordScript, value: wordScript, onPress: onWordScript },
    onTafsir && { key: 'tafsir', label: dockText.tafsir, value: tafsir, onPress: onTafsir },
    onCycleStopAt && { key: 'stop-at', label: dockText.stopAt, value: dockText.stopAtValue[stopAt], onPress: onCycleStopAt },
    onToggleDim && {
      key: 'while-playing',
      label: dockText.whilePlaying,
      value: dimWhilePlaying ? dockText.dimOn : dockText.dimOff,
      onPress: onToggleDim,
    },
  ];
  const rows = candidates.filter((r): r is OptionRow => !!r);

  const percent = Math.round(Math.min(1, Math.max(0, download?.progress ?? 0)) * 100);
  const idle = download?.state === 'idle';

  return (
    <View style={[StyleSheet.absoluteFill, styles.scrim, { paddingBottom: Math.max(12, bottomInset + 8) }]} testID={testID}>
      <Pressable
        testID="reading-options-scrim"
        accessibilityRole="button"
        accessibilityLabel={dockText.close}
        onPress={onClose}
        style={StyleSheet.absoluteFill}
      />
      <Glass kind="chrome" strength="sheet" radius={32} backing={0.92} style={styles.sheet}>
        <View accessibilityViewIsModal accessibilityLabel={dockText.optionsTitle} onAccessibilityEscape={onClose} style={styles.body}>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
              {dockText.optionsTitle}
            </Text>
            <Pressable
              testID="reading-options-close"
              accessibilityRole="button"
              accessibilityLabel={dockText.close}
              onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Icon name="close" color={j.ink} size={18} />
            </Pressable>
          </View>

          <ScrollView bounces={false} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>
            <View>
              {rows.map((r, i) => (
                <Row key={r.key} testID={`option-${r.key}`} label={r.label} value={r.value} onPress={r.onPress} first={i === 0} />
              ))}
            </View>

            {download ? (
              <View style={[styles.card, { borderColor: j.cardBorder }]}>
                <View style={styles.cardText}>
                  <Text style={[styles.cardTitle, { color: j.ink }]}>
                    {download.state === 'done' ? dockText.downloadDoneTitle : dockText.downloadTitle}
                  </Text>
                  <Text accessibilityLiveRegion="polite" style={[styles.cardBody, { color: j.muted }]}>
                    {download.state === 'done'
                      ? dockText.downloadDoneBody
                      : download.state === 'downloading'
                        ? dockText.downloadingBody(percent)
                        : dockText.downloadBody(download.sizeMb)}
                  </Text>
                </View>
                <Pressable
                  testID="option-download"
                  accessibilityRole="button"
                  accessibilityLabel={dockText.downloadLabel}
                  accessibilityValue={idle ? undefined : { text: download.state === 'done' ? dockText.downloadDone : `${percent}%` }}
                  accessibilityState={{ disabled: !idle, busy: download.state === 'downloading' }}
                  disabled={!idle}
                  onPress={() => {
                    void haptics.tick();
                    download.onDownload();
                  }}
                  style={({ pressed }) => [
                    styles.action,
                    idle ? { backgroundColor: j.buttonFill, borderColor: j.buttonFill } : { borderColor: j.cardBorder },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text maxFontSizeMultiplier={1.2} style={[styles.actionText, { color: idle ? j.buttonInk : j.ink }]}>
                    {idle ? dockText.download : download.state === 'done' ? dockText.downloadDone : `${percent}%`}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {onAllSettings ? (
              <Row testID="option-all-settings" label={dockText.allSettings} onPress={onAllSettings} accent first={rows.length === 0 && !download} />
            ) : null}
          </ScrollView>
        </View>
      </Glass>
    </View>
  );
}

const styles = StyleSheet.create({
  // Above the dock (zIndex 5), which otherwise covers the lower rows.
  scrim: { backgroundColor: SCRIM, justifyContent: 'flex-end', padding: 12, zIndex: 20, elevation: 20 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: 700, alignSelf: 'center', borderRadius: 32 },
  body: { padding: 16, gap: 12, flexShrink: 1 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 17, fontWeight: '700' },
  close: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  scroll: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth },
  rowFirst: { borderTopWidth: 0 },
  rowLabel: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 14 },
  rowValue: { maxWidth: 170, flexShrink: 1, fontFamily: font.uiMedium, fontSize: 13 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 18, borderWidth: 1 },
  cardText: { flex: 1, gap: 2 },
  cardTitle: { fontFamily: font.uiSemiBold, fontSize: 14, fontWeight: '700' },
  cardBody: { fontFamily: font.ui, fontSize: 12, lineHeight: 17 },
  action: { minWidth: 64, height: 44, paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  pressed: { opacity: 0.6 },
});
