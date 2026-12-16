import {
  accessibilityAddTraits,
  accessibilityElement,
  accessibilityLabel,
  contentShape,
  onLongPressGesture,
  onTapGesture,
  shapes,
} from '@expo/ui/swift-ui/modifiers';

/**
 * Modifiers that make a stack of views one tappable row: a tap, a single VoiceOver element named by
 * `label` (its children are not read again), the button trait, and the whole row as the hit area
 * (so a tap on the gap beside a Spacer still lands). `onLongPress` goes on the same view, after the
 * tap, so the two never compete as parent and child gestures.
 */
export function tappable(label: string, onPress: () => void, onLongPress?: () => void) {
  return [
    onTapGesture(onPress),
    ...(onLongPress ? [onLongPressGesture(onLongPress)] : []),
    accessibilityElement('ignore'),
    accessibilityLabel(label),
    accessibilityAddTraits(['isButton']),
    contentShape(shapes.rectangle()),
  ];
}
