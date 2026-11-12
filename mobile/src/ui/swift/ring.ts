import { accessibilityLabel, frame, gaugeStyle, scaleEffect, tint } from '@expo/ui/swift-ui/modifiers';

/** The system's circular-capacity gauge has a fixed size of about this many points. */
const NATIVE_RING = 58;

/**
 * A circular gauge at `size` points. The native gauge ignores `frame` and draws at its own size, so
 * it is scaled first and the frame then sets the layout size (no overflow into the neighbour).
 */
export function ringModifiers(size: number, color: string, label: string) {
  return [
    gaugeStyle('circularCapacity'),
    tint(color),
    scaleEffect(size / NATIVE_RING),
    frame({ width: size, height: size }),
    accessibilityLabel(label),
  ];
}
