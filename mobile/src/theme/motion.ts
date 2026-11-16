import type { WithSpringConfig } from 'react-native-reanimated';

export const springs = {
  snappy: { mass: 1, stiffness: 520, damping: 38 },
  smooth: { mass: 1, stiffness: 320, damping: 30 },
  gentle: { mass: 1, stiffness: 180, damping: 24 },
} satisfies Record<string, WithSpringConfig>;

export const FADE_MS = 200;
export const HIGHLIGHT_MS = 600;
/** The repeat ring and progress lines move to a new value over this long. */
export const PROGRESS_MS = 250;
