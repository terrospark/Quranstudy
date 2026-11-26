import { calculatePrayerTimes, formatPrayerTime } from '../times';
import { cityById } from '../cities';
it('shows Abu Dhabi local clock whatever the device zone', () => {
  const t = calculatePrayerTimes(cityById('abu-dhabi'), new Date(2026, 10, 17, 12));
  expect(formatPrayerTime(t.Dhuhr, 'en-GB')).toBe('12:08');
  expect(formatPrayerTime(t.Maghrib, 'en-GB')).toBe('17:37');
});
