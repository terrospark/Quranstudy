import { router } from '../../navigation/router';
import type { Chapter } from '../../api/types';
import { copy } from '../../copy';
import { useContentDimensions } from '../../ui/primitives/contentWidth';
import { useStartPortionHere } from '../river/useStartPortionHere';
import { LOW_WINDOW } from './ReadingModeSwitch';
import { readerMenuItems, showReaderMenu } from './readerMenu';
import { useReaderSettings } from './readerSettings';
import { otherStudyShows, useStudyShow, useTajweedKey } from './studyShow';

/** Opens Study's ••• menu. In a window too short for the surah strip, the strip's actions are in it. */
export function useStudyMenu(opts: {
  chapter: number;
  meta: Chapter | undefined;
  onVoice?: () => void;
  /** The header has no room for its Meanings toggle, so the menu offers it. */
  withMeanings: boolean;
}): () => void {
  const { chapter, meta, onVoice, withMeanings } = opts;
  const portion = useStartPortionHere(chapter);
  const showTranslation = useReaderSettings((s) => s.showTranslation);
  const showWordMeanings = useReaderSettings((s) => s.showWordMeanings);
  const stowed = useContentDimensions().height < LOW_WINDOW;
  const { show } = useStudyShow();
  const tajweedKey = useTajweedKey();
  const push = (path: string) => router.push(path as never);
  return () => {
    const { setShowTranslation, setShowWordMeanings } = useReaderSettings.getState();
    showReaderMenu(
      readerMenuItems({
        push,
        onVoice,
        portion,
        about: meta ? () => push(`/reader/info?chapter=${chapter}`) : undefined,
        study: stowed
          ? [
              ...otherStudyShows(show),
              ...(tajweedKey ? [{ title: copy.tajweedLegendTitle, run: () => push(`/reader/tajweed?chapter=${chapter}`) }] : []),
            ]
          : undefined,
        translation: { shown: showTranslation, set: setShowTranslation },
        meanings: withMeanings ? { shown: showWordMeanings, set: setShowWordMeanings } : undefined,
      }),
    );
  };
}
