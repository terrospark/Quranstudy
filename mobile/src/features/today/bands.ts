import type { DayBand } from '../../theme/palettes';

export const BAND_LABEL: Record<DayBand, string> = {
  afterFajr: 'After Fajr',
  midday: 'Midday',
  maghrib: 'After Maghrib',
  night: 'After Isha',
};
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "After Isha · Wednesday". */
export function bandLine(band: DayBand, date: Date): string {
  return `${BAND_LABEL[band]} · ${WEEKDAYS[date.getDay()]}`;
}
