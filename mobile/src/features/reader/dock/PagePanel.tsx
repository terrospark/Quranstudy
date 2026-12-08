import { Pressable, StyleSheet, View } from 'react-native';
import { haptics } from '../../../haptics';
import { withAlpha } from '../../../theme/contrast';
import { useJariya } from '../../../theme/theme';
import { type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { Glass } from '../../../ui/Glass';
import { Icon } from '../../../ui/icons';
import { dockText } from '../text/dock';
import type { AutoScrollSpeed } from './types';

/** One paper the page can be printed on. Colours come from the caller; the panel invents none. */
export interface PaperSwatch {
  id: string;
  /** Shown under the chip, e.g. "Match app". */
  label: string;
  /** The paper colour: the chip's fill. */
  page: string;
  /** The ink or frame colour: the dot inside the chip. */
  dot: string;
}

export interface PagePanelProps {
  swatches: readonly PaperSwatch[];
  selectedSwatchId: string;
  onSelectSwatch: (id: string) => void;
  /** Right of "Page", e.g. "Follows your app theme". */
  paperNote?: string;
  /** Right of "Text size", e.g. "Printed 15 lines. A+ moves to Scroll". */
  zoomNote?: string;
  onSmaller: () => void;
  onLarger: () => void;
  canSmaller?: boolean;
  canLarger?: boolean;
  tajweedOn: boolean;
  onToggleTajweed: () => void;
  tajweedAvailable?: boolean;
  recallOn: boolean;
  onToggleRecall: () => void;
  recallAvailable?: boolean;
  autoScroll: AutoScrollSpeed;
  /** Steps Off → Slow → Steady → Fast → Off; the caller owns the order. */
  onCycleAutoScroll: () => void;
  autoScrollAvailable?: boolean;
  /** Opens "Reading options". The row is left out without it. */
  onMore?: () => void;
  /** Opens the full reader settings. The row is left out without it. */
  onAllSettings?: () => void;
  /** Closes the panel from the X in its header. The X is left out without it. */
  onClose?: () => void;
  testID?: string;
}

function Switch({ label, a11yLabel, on, onPress, testID }: { label: string; a11yLabel: string; on: boolean; onPress: () => void; testID: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={a11yLabel}
      accessibilityValue={label === a11yLabel ? undefined : { text: label }}
      accessibilityState={{ checked: on }}
      onPress={() => {
        void haptics.select();
        onPress();
      }}
      style={({ pressed }) => [
        styles.toggle,
        on ? { backgroundColor: j.buttonFill, borderColor: j.buttonFill } : { borderColor: j.cardBorder },
        pressed && styles.pressed,
      ]}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.2}
        style={[styles.toggleText, { color: on ? j.buttonInk : j.ink }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Step({ label, a11yLabel, onPress, disabled, testID }: { label: string; a11yLabel: string; onPress: () => void; disabled?: boolean; testID: string }) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={() => {
        void haptics.tick();
        onPress();
      }}
      style={({ pressed }) => [styles.step, { borderColor: j.cardBorder }, disabled && styles.disabled, pressed && styles.pressed]}
    >
      <Text allowFontScaling={false} style={[styles.stepText, { color: j.ink }]}>
        {label}
      </Text>
    </Pressable>
  );
}

function LinkRow({ label, accent, onPress, testID }: { label: string; accent?: boolean; onPress: () => void; testID: string }) {
  const j = useJariya();
  const ink = accent ? j.accent : j.ink;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.link, { borderTopColor: j.cardBorder }, pressed && styles.pressedRow]}
    >
      <Text maxFontSizeMultiplier={1.4} style={[accent ? styles.linkAccent : styles.linkText, { color: ink }]}>
        {label}
      </Text>
      <Icon name="chevron" color={accent ? j.accent : j.muted} size={16} />
    </Pressable>
  );
}

/** The "Aa Page" quick panel: paper, text size, and the Tajweed / Recall / Auto-scroll switches. */
export function PagePanel({
  swatches,
  selectedSwatchId,
  onSelectSwatch,
  paperNote,
  zoomNote,
  onSmaller,
  onLarger,
  canSmaller = true,
  canLarger = true,
  tajweedOn,
  onToggleTajweed,
  tajweedAvailable = true,
  recallOn,
  onToggleRecall,
  recallAvailable = true,
  autoScroll,
  onCycleAutoScroll,
  autoScrollAvailable = true,
  onMore,
  onAllSettings,
  onClose,
  testID = 'page-panel',
}: PagePanelProps) {
  const j = useJariya();
  const scrolling = autoScrollAvailable && autoScroll !== 'off';
  const anySwitch = tajweedAvailable || recallAvailable || autoScrollAvailable;
  const note =
    recallAvailable && recallOn
      ? dockText.noteRecall
      : scrolling
        ? dockText.noteAutoScroll
        : tajweedAvailable && tajweedOn
          ? dockText.noteTajweed
          : dockText.noteDefault;
  return (
    <Glass kind="chrome" strength="card" radius={24} style={styles.panel} testID={testID}>
      <View style={styles.body}>
        <View style={styles.head}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            {dockText.panelTitle}
          </Text>
          {paperNote ? (
            <View style={styles.noteEnd}>
              <Text numberOfLines={2} style={[styles.note, { color: j.muted }]}>
                {paperNote}
              </Text>
            </View>
          ) : null}
          {onClose ? (
            <Pressable
              testID="page-panel-close"
              accessibilityRole="button"
              accessibilityLabel={dockText.close}
              hitSlop={6}
              onPress={() => {
                void haptics.tick();
                onClose();
              }}
              style={({ pressed }) => [styles.close, { backgroundColor: withAlpha(j.ink, pressed ? 0.14 : 0.07) }]}
            >
              <Icon name="close" color={j.ink} size={16} />
            </Pressable>
          ) : null}
        </View>

        <View accessibilityRole="radiogroup" accessibilityLabel={dockText.panelTitle} style={styles.swatches}>
          {swatches.map((s) => {
            const on = s.id === selectedSwatchId;
            return (
              <Pressable
                key={s.id}
                testID={`paper-${s.id}`}
                accessibilityRole="radio"
                accessibilityLabel={s.label}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  void haptics.select();
                  onSelectSwatch(s.id);
                }}
                style={({ pressed }) => [styles.swatch, pressed && styles.pressed]}
              >
                <View style={[styles.ring, { borderColor: on ? j.accent : 'transparent' }]}>
                  <View style={[styles.chip, { backgroundColor: s.page, borderColor: j.cardBorder }]}>
                    <View style={[styles.dot, { backgroundColor: s.dot }]} />
                  </View>
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  maxFontSizeMultiplier={1.2}
                  style={[styles.swatchText, { color: on ? j.accent : j.muted }]}
                >
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.section, { borderTopColor: j.cardBorder }]}>
          <View style={styles.sizeText}>
            <Text style={[styles.title, { color: j.ink }]}>{dockText.textSize}</Text>
            {zoomNote ? <Text style={[styles.note, { color: j.muted }]}>{zoomNote}</Text> : null}
          </View>
          <Step testID="text-smaller" label={dockText.smaller} a11yLabel={dockText.smallerLabel} onPress={onSmaller} disabled={!canSmaller} />
          <Step testID="text-larger" label={dockText.larger} a11yLabel={dockText.largerLabel} onPress={onLarger} disabled={!canLarger} />
        </View>

        {anySwitch ? (
          <>
            <View style={[styles.section, styles.toggles, { borderTopColor: j.cardBorder }]}>
              {tajweedAvailable ? (
                <Switch testID="switch-tajweed" label={dockText.tajweed} a11yLabel={dockText.tajweed} on={tajweedOn} onPress={onToggleTajweed} />
              ) : null}
              {recallAvailable ? (
                <Switch testID="switch-recall" label={dockText.recall} a11yLabel={dockText.recall} on={recallOn} onPress={onToggleRecall} />
              ) : null}
              {autoScrollAvailable ? (
                <Switch
                  testID="switch-autoscroll"
                  label={scrolling ? dockText.autoScrollOn(dockText.autoScrollSpeed[autoScroll]) : dockText.autoScroll}
                  a11yLabel={dockText.autoScroll}
                  on={scrolling}
                  onPress={onCycleAutoScroll}
                />
              ) : null}
            </View>
            <Text accessibilityLiveRegion="polite" style={[styles.note, styles.toggleNote, { color: j.muted }]}>
              {note}
            </Text>
          </>
        ) : null}

        {onMore ? <LinkRow testID="panel-more" label={dockText.more} onPress={onMore} /> : null}
        {onAllSettings ? <LinkRow testID="panel-settings" label={dockText.allSettings} accent onPress={onAllSettings} /> : null}
      </View>
    </Glass>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: 24 },
  body: { padding: 14, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontFamily: font.uiSemiBold, fontSize: 13, fontWeight: '700' },
  note: { fontFamily: font.ui, fontSize: 12 },
  noteEnd: { flex: 1, alignItems: 'flex-end' },
  /** 32pt circle, 44pt to the finger with its hit slop; pushed to the end when there is no note. */
  close: { width: 32, height: 32, borderRadius: 16, marginStart: 'auto', alignItems: 'center', justifyContent: 'center' },
  swatches: { flexDirection: 'row', gap: 4 },
  swatch: { flex: 1, alignItems: 'center', gap: 6, paddingVertical: 4, borderRadius: 14 },
  ring: { padding: 2, borderWidth: 2, borderRadius: 18 },
  chip: { width: 44, height: 44, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 16, height: 16, borderRadius: 8 },
  swatchText: { fontFamily: font.uiSemiBold, fontSize: 11 },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth },
  sizeText: { flex: 1, gap: 2 },
  step: { minWidth: 48, height: 44, paddingHorizontal: 13, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  toggles: { gap: 6 },
  toggle: { flex: 1, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  toggleText: { fontFamily: font.uiSemiBold, fontSize: 13 },
  toggleNote: { minHeight: 17 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderTopWidth: StyleSheet.hairlineWidth },
  linkText: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 14 },
  linkAccent: { flex: 1, fontFamily: font.uiSemiBold, fontSize: 13 },
  pressed: { opacity: 0.6, transform: [{ scale: 0.96 }] },
  pressedRow: { opacity: 0.6 },
  disabled: { opacity: 0.4 },
});
