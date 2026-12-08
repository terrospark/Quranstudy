import { copy } from '../../copy';
import { useMushafStyle } from '../reader/mushafStyles';
import { useReaderSettings } from '../reader/readerSettings';

/** The Customise "Mushaf style" row's subtitle: the paper in use, so the Look and the page can be read side by side. */
export function usePaperSubtitle(): string {
  const style = useMushafStyle(useReaderSettings((s) => s.mushafStyle));
  return `${style.name} · ${copy.customizeMushafStyleHint}`;
}
