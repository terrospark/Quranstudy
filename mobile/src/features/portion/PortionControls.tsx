import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useChapters } from '../../api/queries';
import { copy } from '../../copy';
import { useJariya } from '../../theme/theme';
import { Icon } from '../../ui/icons';
import { sheet } from '../reader/sheetStyles';
import { startKey, whereLabel } from '../river/portionCard';

/** The amount sits between two fixed buttons: beyond this the row cannot hold it at 320 pt. */
const MAX_SCALE = 1.5;

/** One of the three ways: a large card, a radio with its selected state read out. */
export function WayCard({
  title,
  hint,
  on,
  onPress,
  testID,
}: {
  title: string;
  hint: string;
  on: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const j = useJariya();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={title}
      accessibilityHint={hint}
      accessibilityState={{ checked: on, selected: on }}
      onPress={onPress}
      style={[
        styles.way,
        { backgroundColor: on ? j.tintFill : j.bg, borderColor: on ? j.ink : j.cardBorder, borderWidth: on ? 2 : 1 },
      ]}
    >
      <View style={styles.wayText}>
        <Text style={[styles.wayTitle, { color: j.ink }]}>{title}</Text>
        <Text style={[styles.wayHint, { color: j.soft }]}>{hint}</Text>
      </View>
      <View style={[styles.dot, { borderColor: on ? j.ink : j.outline, backgroundColor: on ? j.ink : 'transparent' }]}>
        {on ? <Icon name="check" color={j.bg} size={16} /> : null}
      </View>
    </Pressable>
  );
}

function Round({ label, sign, disabled, onPress }: { label: string; sign: string; disabled: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.round, { borderColor: disabled ? j.outline : j.ink }]}
    >
      <Text style={[styles.sign, { color: disabled ? j.muted : j.ink }]}>{sign}</Text>
    </Pressable>
  );
}

/** − amount + : "5 ayat a day" between two large buttons. */
export function AmountStepper({
  amount,
  unitLabel,
  min = 1,
  max,
  decreaseLabel,
  increaseLabel,
  onStep,
  testID,
}: {
  amount: number;
  /** The unit already worded for this amount ("ayat", "pages"). */
  unitLabel: string;
  min?: number;
  max: number;
  decreaseLabel: string;
  increaseLabel: string;
  onStep: (dir: 1 | -1) => void;
  testID?: string;
}) {
  const j = useJariya();
  const text = copy.amountPerDay(`${amount} ${unitLabel}`);
  return (
    <View style={styles.stepper}>
      <Round label={decreaseLabel} sign="−" disabled={amount <= min} onPress={() => onStep(-1)} />
      <View accessible accessibilityLabel={text} style={styles.amountBox}>
        <Text
          testID={testID}
          accessibilityLiveRegion="polite"
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={MAX_SCALE}
          style={[styles.amount, { color: j.ink }]}
        >
          {text}
        </Text>
      </View>
      <Round label={increaseLabel} sign="+" disabled={amount >= max} onPress={() => onStep(1)} />
    </View>
  );
}

function Pill({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const j = useJariya();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.pill, { backgroundColor: on ? j.buttonFill : j.tintFill }]}
    >
      <Text style={[styles.pillText, { color: on ? j.buttonInk : j.tintInk }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * "Start from": where the day's slice begins. `startsAt` is the saved start, shown above the choices.
 * `readerPath` (reading only) adds "Where I'm reading".
 */
export function StartPicker({
  startsAt,
  readerPath,
  onPick,
}: {
  startsAt: string | null;
  readerPath?: string | null;
  onPick: (verseKey: string) => void;
}) {
  const j = useJariya();
  const chapters = useChapters().data ?? [];
  const [choosing, setChoosing] = useState(false);
  // Which pill is lit. Nothing until the Learner picks: the saved start is the line above.
  const [mode, setMode] = useState<'here' | 'surah' | null>(null);
  const reading = startKey(readerPath ?? null);
  const label = startsAt ? whereLabel(`/reader/${startsAt.replace(':', '?verse=')}`, chapters) : null;
  return (
    <View style={styles.start}>
      <Text style={[styles.groupLabel, { color: j.soft }]}>{copy.startFrom}</Text>
      {label ? <Text style={[styles.startsAt, { color: j.ink }]}>{label}</Text> : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={copy.startFrom} style={styles.startActions}>
        {reading ? (
          <Pill
            label={copy.startWhereReading}
            on={mode === 'here'}
            onPress={() => {
              setMode('here');
              setChoosing(false);
              onPick(reading);
            }}
          />
        ) : null}
        <Pill
          label={copy.chooseSurah}
          on={mode === 'surah'}
          onPress={() => {
            setMode('surah');
            setChoosing((c) => !c);
          }}
        />
      </View>
      {choosing && mode === 'surah'
        ? chapters.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="radio"
              accessibilityLabel={`${c.id} · ${c.nameSimple}`}
              accessibilityState={{ checked: false }}
              onPress={() => {
                setChoosing(false);
                onPick(`${c.id}:1`);
              }}
              style={sheet.row}
            >
              <Text style={[sheet.rowText, { color: j.ink }]}>{`${c.id} · ${c.nameSimple}`}</Text>
            </Pressable>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  way: { minHeight: 76, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  wayText: { flex: 1, gap: 2 },
  wayTitle: { fontFamily: 'Fraunces-SemiBold', fontSize: 20, lineHeight: 26 },
  wayHint: { fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 20 },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: { minWidth: 52, minHeight: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sign: { fontFamily: 'Inter-SemiBold', fontSize: 24 },
  amountBox: { flex: 1, minWidth: 0, alignItems: 'center' },
  amount: { flexShrink: 1, minWidth: 0, textAlign: 'center', fontFamily: 'Inter-SemiBold', fontSize: 18, lineHeight: 24 },
  groupLabel: { fontFamily: 'Inter-Medium', fontSize: 13 },
  start: { gap: 8 },
  startsAt: { fontFamily: 'Inter-Regular', fontSize: 16 },
  startActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center' },
  pillText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
});
