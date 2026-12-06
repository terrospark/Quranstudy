import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useVersesByPage } from '../../../api/queries';
import type { MushafStyle } from '../../reader/mushafStyles';
import { useQcfPageFont } from '../../reader/qcfFont';
import type { RecitePassage } from '../useRecitePassage';
import type { ReciteWord } from '../useReciteSession';
import { RecitePage } from './RecitePage';
import { recitePageModel } from './recitePageModel';

/** The page is laid out at this size and drawn smaller, so the thumbnail is the real page, line for line. */
const LAYOUT_WIDTH = 360;
const LAYOUT_HEIGHT = 560;
const NO_PULSE = null;

/**
 * A still picture of the passage's printed page for the Memorize tab. It also starts the page font loading,
 * so the recitation screen opens with the font ready. Nothing on it moves: it is a static, memoised view.
 */
export const PageThumbnail = memo(function PageThumbnail({
  passage,
  words,
  style,
  width,
}: {
  passage: RecitePassage;
  words: readonly ReciteWord[];
  style: MushafStyle;
  width: number;
}) {
  const page = passage.ayat[0]?.words[0]?.page ?? 1;
  const { data: verses } = useVersesByPage(page);
  const family = useQcfPageFont(page, true);
  const model = useMemo(() => (verses ? recitePageModel(verses, page, passage) : null), [verses, page, passage]);
  const scale = width / LAYOUT_WIDTH;
  const height = LAYOUT_HEIGHT * scale;
  return (
    <View
      testID="recite-thumbnail"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.frame, { width, height, backgroundColor: style.page, borderColor: style.rule }]}
    >
      {model ? (
        <View style={[styles.inner, { transform: [{ scale }] }]} pointerEvents="none">
          <RecitePage
            model={model}
            words={words}
            style={style}
            family={family}
            fallbackFamily="UthmanicHafs"
            width={LAYOUT_WIDTH}
            height={LAYOUT_HEIGHT}
            tries={0}
            peeking={false}
            gild={false}
            pulse={NO_PULSE}
            header={passage.surahName}
            reduced
            accessibilityLabel=""
          />
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  frame: { borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  inner: { position: 'absolute', left: 0, top: 0, width: LAYOUT_WIDTH, height: LAYOUT_HEIGHT, transformOrigin: 'top left' },
});
