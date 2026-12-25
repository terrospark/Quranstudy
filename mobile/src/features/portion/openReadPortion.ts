import { router } from '../../navigation/router';
import { readerSurface, useReaderSettings } from '../reader/readerSettings';

/** The Daily Portion is always read in Study, whichever view the reader was last left in. */
export function showStudy(): void {
  const settings = useReaderSettings.getState();
  if (readerSurface(settings) !== 'study') settings.setLayout('wordByWord');
}

/** Opens today's portion to read. One place, so every button that leads to it opens Study. */
export function openReadPortion(path: string): void {
  showStudy();
  router.push(path as never);
}
