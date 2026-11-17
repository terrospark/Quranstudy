import type { ReactNode } from 'react';
import { Circle, HStack, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, foregroundStyle, frame, lineLimit, strokeBorder } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import type { WeekDay } from '../../features/read/weekDays';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { SwiftGlassCard, swiftFont } from '../../ui/swift';

type Props = { streak: number; week: WeekDay[]; points: number | null; seconds: number; ayatRead: number };

function Tile({ icon, color, value, caption, hug }: { icon: SFSymbol; color: string; value: string; caption: string; hug?: boolean }) {
  const j = useJariya();
  return (
    <SwiftGlassCard compact hug={hug} radius={16}>
      <HStack spacing={8} alignment="center">
        <Image systemName={icon} size={18} color={color} />
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), lineLimit(1)]}>{value}</Text>
      </HStack>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), lineLimit(1)]}>{caption}</Text>
    </SwiftGlassCard>
  );
}

/** A narrow stacked tile (icon, value, caption) so four share a phone row without scrolling. */
function StackedTile({ icon, color, value, caption }: { icon: SFSymbol; color: string; value: string; caption: string }) {
  const j = useJariya();
  return (
    <SwiftGlassCard compact radius={16}>
      <VStack spacing={4} alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
        <Image systemName={icon} size={18} color={color} />
        <Text modifiers={[swiftFont('uiSemiBold', 16), foregroundStyle(j.ink), lineLimit(1)]}>{value}</Text>
        <Text modifiers={[swiftFont('ui', 11), foregroundStyle(j.muted), lineLimit(1)]}>{caption}</Text>
      </VStack>
    </SwiftGlassCard>
  );
}

/** Seven 28 pt circles: done = teal with a check, today = outlined, rest and missed = sand with the letter. */
export function WeekCirclesSwift({ days }: { days: WeekDay[] }) {
  const j = useJariya();
  return (
    <HStack spacing={6}>
      {days.map((d) => {
        const fill = d.status === 'done' ? j.teal : d.status === 'today' ? 'transparent' : j.track;
        return (
          <ZStack key={d.date} alignment="center" modifiers={[frame({ width: 28, height: 28 }), accessibilityLabel(`${d.name}, ${d.status}`)]}>
            <Circle
              modifiers={[
                foregroundStyle(fill),
                ...(d.status === 'today' ? [strokeBorder({ content: j.ink, style: { lineWidth: 1.5 }, shape: 'circle' })] : []),
              ]}
            />
            {d.status === 'done' ? (
              <Image systemName="checkmark" size={12} color={j.card} />
            ) : (
              <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(d.status === 'today' ? j.ink : j.soft)]}>{d.letter}</Text>
            )}
          </ZStack>
        );
      })}
    </HStack>
  );
}

/** Streak, the week, points, time read and % completed (spec §6.1); a stacked block on phones, one row on tablets. */
export function StatsStripSwift({ streak, week, points, seconds, ayatRead }: Props) {
  const j = useJariya();
  const { isTablet } = useLayout();
  const pointsValue = points === null ? copy.noPoints : formatCompact(points);
  const timeValue = formatDuration(seconds);
  const doneValue = formatPercent(ayatRead, TOTAL_AYAT);
  if (!isTablet) {
    // Phone: everything visible at once, no hidden horizontal scroll: the week on top, four stats under it.
    return (
      <VStack testID="stats-block" spacing={12} alignment="leading">
        <SwiftGlassCard compact radius={16}>
          <HStack alignment="center" modifiers={[frame({ maxWidth: Infinity })]}>
            <WeekCirclesSwift days={week} />
          </HStack>
        </SwiftGlassCard>
        <HStack spacing={8} alignment="top">
          <StackedTile icon="flame.fill" color={j.flame} value={String(streak)} caption={copy.statStreak} />
          <StackedTile icon="sparkle" color={j.goldText} value={pointsValue} caption={copy.statPoints} />
          <StackedTile icon="clock" color={j.ink} value={timeValue} caption={copy.statTime} />
          <StackedTile icon="book" color={j.ink} value={doneValue} caption={copy.statCompleted} />
        </HStack>
      </VStack>
    );
  }
  const hug = false;
  const tiles: ReactNode[] = [
    <Tile key="streak" icon="flame.fill" color={j.flame} value={String(streak)} caption={copy.statStreak} hug={hug} />,
    <SwiftGlassCard key="week" compact hug={hug} radius={16}>
      <WeekCirclesSwift days={week} />
    </SwiftGlassCard>,
    <Tile key="points" icon="sparkle" color={j.goldText} value={pointsValue} caption={copy.statPoints} hug={hug} />,
    <Tile key="time" icon="clock" color={j.ink} value={timeValue} caption={copy.statTime} hug={hug} />,
    <Tile key="done" icon="book" color={j.ink} value={doneValue} caption={copy.statCompleted} hug={hug} />,
  ];
  return (
    <HStack testID="stats-row" spacing={12} alignment="top">
      {tiles}
    </HStack>
  );
}
