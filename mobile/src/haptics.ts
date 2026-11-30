import * as Haptics from 'expo-haptics';
import { useThemeSettings } from './theme/settings';

const THROTTLE_MS = 120;

type Kind = 'select' | 'tick' | 'reveal' | 'complete' | 'refresh' | 'warn' | 'success';

const last: Partial<Record<Kind, number>> = {};

/** Runs `fire` unless the same kind fired less than 120 ms ago. */
async function gated(kind: Kind, fire: () => Promise<void>): Promise<void> {
  if (!useThemeSettings.getState().haptics) return;
  const now = Date.now();
  const prev = last[kind];
  if (prev !== undefined && now - prev < THROTTLE_MS) return;
  last[kind] = now;
  try {
    await fire();
  } catch {
    // Devices without a haptic engine reject; that is not an error for callers.
  }
}

export const haptics = {
  select: (): Promise<void> => gated('select', () => Haptics.selectionAsync()),
  tick: (): Promise<void> =>
    gated('tick', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  reveal: (): Promise<void> =>
    gated('reveal', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft)),
  complete: (): Promise<void> =>
    gated('complete', async () => {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      await new Promise<void>((resolve) => setTimeout(resolve, THROTTLE_MS));
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }),
  refresh: (): Promise<void> =>
    gated('refresh', () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Rigid)),
  success: (): Promise<void> =>
    gated('success', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warn: (): Promise<void> =>
    gated('warn', () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};
