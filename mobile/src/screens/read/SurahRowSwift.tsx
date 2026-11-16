import { Divider, HStack, Rectangle, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import type { Chapter, ChapterRead } from '../../api/types';
import { surahProgress } from '../../features/read/surahProgress';
import { useJariya } from '../../theme/theme';
import { swiftFont, tappable } from '../../ui/swift';
import { SwiftNumberMark } from '../../ui/swift';

/** A paper surah row with a number mark, secondary subtitle and partial-read underline. */
export function SurahRowSwift({ chapter, read, onOpen }: { chapter: Chapter; read: ChapterRead | undefined; onOpen: (verse: number | null) => void }) {
  const j = useJariya();
  const progress = surahProgress(chapter, read);
  const place = chapter.revelationPlace === 'madinah' ? 'Madinah' : 'Makkah';
  return (
    <VStack spacing={0}>
      <HStack
        spacing={12}
        alignment="center"
        modifiers={[padding({ vertical: 12 }), ...tappable(`${chapter.id}. ${chapter.nameSimple}, ${chapter.versesCount} ayahs, ${place}`, () => onOpen(progress.verse))]}
      >
        <SwiftNumberMark n={chapter.id} />
        <VStack alignment="leading" spacing={3}>
          <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{`${chapter.versesCount} āyāt · ${place}`}</Text>
        </VStack>
        <Spacer />
        <Text modifiers={[foregroundStyle(j.ink)]}>{chapter.nameArabic}</Text>
      </HStack>
      {progress.fraction > 0 && progress.fraction < 1 ? (
        <Rectangle modifiers={[frame({ width: 300 * progress.fraction, height: 2 }), foregroundStyle(j.accent)]} />
      ) : null}
      <Divider />
    </VStack>
  );
}
