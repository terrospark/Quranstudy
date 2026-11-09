import type { ViewStyle } from 'react-native';
import type { Jariya } from '../theme/palettes';

/**
 * A destructive button is outlined; when it cannot be pressed yet it keeps full
 * opacity with an outline border and muted text, never a faded red.
 */
export function destructiveButton(j: Jariya, enabled: boolean): { button: ViewStyle; ink: string } {
  return {
    button: { borderWidth: 1.5, borderColor: enabled ? j.error : j.outline, opacity: 1 },
    ink: enabled ? j.error : j.muted,
  };
}
