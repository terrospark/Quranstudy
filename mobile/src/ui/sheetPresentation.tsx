import type { Jariya } from '../theme/palettes';

/** How a sheet screen (word, ayah, family settings, …) is presented: a native form sheet, swiped away. */
export function sheetPresentation(j: Jariya) {
  return {
    presentation: 'formSheet' as const,
    sheetAllowedDetents: [0.5, 1],
    sheetGrabberVisible: true,
    contentStyle: { backgroundColor: j.card },
  };
}
