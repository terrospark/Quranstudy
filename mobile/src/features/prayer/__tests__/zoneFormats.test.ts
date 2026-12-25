import { getZonedDateParts, instantToWallTime, wallTimeToInstant } from '../times';

/** Making a formatter is slow, and Today reads the clock dozens of times as the app opens. */
it('makes a zone its formatters once, however many readings are asked for', () => {
  const make = jest.spyOn(Intl, 'DateTimeFormat');
  const read = (zone: string) => {
    for (let hour = 0; hour < 24; hour += 1) {
      const instant = new Date(Date.UTC(2026, 11, 24, hour, 30));
      getZonedDateParts(instant, zone);
      expect(wallTimeToInstant(instantToWallTime(instant, zone), zone)).toEqual(instant);
    }
  };
  read('Asia/Dubai');
  read('Africa/Lagos');
  read('Asia/Dubai');
  expect(make).toHaveBeenCalledTimes(4);
  make.mockRestore();
});
