import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { isRtl } from '../../i18n/language';
import { useLanguageCode } from '../../i18n/store';
import { radius, space } from '../../theme/scale';
import type { Lacquer } from '../../theme/lacquer';
import { Icon } from '../../ui/icons';
import { BeadCounter } from './BeadCounter';
import { LacquerGround, useLacquer } from './Lacquer';

const DOCK_RADIUS = 28;
const EDGE = 1.5;

interface Props {
  steps: number[];
  taps: number;
  onTap(): void;
  /** Takes one count back (the counter's long press); omitted, the counter has no such action. */
  onUntap?(): void;
  /** Turn to the previous or next dhikr; null at the chapter's ends. */
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
  /** The safe area under the dock: its lacquer runs down to the edge of the screen. */
  bottomInset: number;
}

/**
 * The lacquer foot of the reading screen: the counter between the two page-turn buttons. It lies
 * outside the page that turns, so it stays still under the hand while the pages move.
 */
export function CounterDock({ steps, taps, onTap, onUntap, onPrevious, onNext, bottomInset }: Props) {
  const l = useLacquer();
  return (
    <View testID="adhkar-dock" style={[styles.dock, { paddingBottom: bottomInset + space.md }]}>
      <LacquerGround radius={DOCK_RADIUS} corners={styles.squareFoot} rules={false} l={l} />
      <View pointerEvents="none" style={[styles.edge, { borderColor: l.metal }]} />
      <TurnButton toward="previous" label={copy.adhkar.previous} onPress={onPrevious} l={l} />
      <BeadCounter steps={steps} taps={taps} onTap={onTap} onUntap={onUntap} />
      <TurnButton toward="next" label={copy.adhkar.next} onPress={onNext} l={l} />
    </View>
  );
}

function TurnButton({ toward, label, onPress, l }: { toward: 'previous' | 'next'; label: string; onPress: (() => void) | null; l: Lacquer }) {
  const rtl = isRtl(useLanguageCode());
  const icon = (toward === 'next') === rtl ? 'back' : 'chevron';
  const disabled = !onPress;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        void haptics.select();
        onPress?.();
      }}
      style={({ pressed }) => [styles.turn, { borderColor: l.metal, opacity: disabled ? 0.35 : 1 }, pressed && styles.pressed]}
    >
      <Icon name={icon} mirror={false} color={l.paper} size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  dock: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, paddingTop: space.md },
  squareFoot: { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  // Its sides and foot fall outside the screen: only the gold line along the top is seen.
  edge: {
    position: 'absolute',
    top: 0,
    left: -EDGE,
    right: -EDGE,
    bottom: -EDGE,
    borderWidth: EDGE,
    borderTopLeftRadius: DOCK_RADIUS,
    borderTopRightRadius: DOCK_RADIUS,
  },
  turn: { width: 52, height: 52, borderRadius: radius.pill, borderWidth: 1.3, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
});
