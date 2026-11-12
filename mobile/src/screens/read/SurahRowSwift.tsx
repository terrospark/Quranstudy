import { Gauge, HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, foregroundStyle, frame, gaugeStyle, onTapGesture, padding, tint } from '@expo/ui/swift-ui/modifiers';
import type { Chapter, ChapterRead } from '../../api/types';
import { surahSubtitle } from '../../features/read/surahSubtitle';
import { useJariya } from '../../theme/theme';
import { swiftFont } from '../../ui/swift';
import { StarBadgeSwift } from './ContinueSwift';

/** A Sand surah row: star badge, name, gold subtitle, progress ring; opens the reader. */
export function SurahRowSwift({ chapter, read, onOpen }: { chapter: Chapter; read: ChapterRead | undefined; onOpen: (verse: number | null) => void }) {
  const j = useJariya();
  const sub = surahSubtitle(chapter, read);
  const pct = Math.round(sub.fraction * 100);
  return (
    <HStack
      spacing={12}
      alignment="center"
      modifiers={[padding({ vertical: 10 }), onTapGesture(() => onOpen(sub.verse)), accessibilityLabel(`${chapter.id}. ${chapter.nameSimple}, ${sub.text}`)]}
    >
      <StarBadgeSwift n={chapter.id} size={40} />
      <VStack alignment="leading" spacing={2}>
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink)]}>{chapter.nameSimple}</Text>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.goldText)]}>{sub.text}</Text>
      </VStack>
      <Spacer />
      <Gauge
        value={sub.fraction}
        min={0}
        max={1}
        modifiers={[gaugeStyle('circularCapacity'), tint(j.ink), frame({ width: 40, height: 40 }), accessibilityLabel(`${chapter.nameSimple}, ${pct} percent`)]}
      />
    </HStack>
  );
}
