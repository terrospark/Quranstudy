import type { ReactNode } from 'react';
import { Circle, HStack, Image, ScrollView, Text, ZStack } from '@expo/ui/swift-ui';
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

/** Streak, the week, points, time read and % completed (spec §6.1); a horizontal scroll on phones. */
export function StatsStripSwift({ streak, week, points, seconds, ayatRead }: Props) {
  const j = useJariya();
  const { isTablet } = useLayout();
  // In the phone's horizontal scroll a tile hugs its content; on a tablet the five share the row.
  const hug = !isTablet;
  const tiles: ReactNode[] = [
    <Tile key="streak" icon="flame.fill" color={j.flame} value={String(streak)} caption={copy.statStreak} hug={hug} />,
    <SwiftGlassCard key="week" compact hug={hug} radius={16}>
      <WeekCirclesSwift days={week} />
    </SwiftGlassCard>,
    <Tile key="points" icon="sparkle" color={j.goldText} value={points === null ? copy.noPoints : formatCompact(points)} caption={copy.statPoints} hug={hug} />,
    <Tile key="time" icon="clock" color={j.ink} value={formatDuration(seconds)} caption={copy.statTime} hug={hug} />,
    <Tile key="done" icon="book" color={j.ink} value={formatPercent(ayatRead, TOTAL_AYAT)} caption={copy.statCompleted} hug={hug} />,
  ];
  if (isTablet) {
    return (
      <HStack testID="stats-row" spacing={12} alignment="top">
        {tiles}
      </HStack>
    );
  }
  return (
    <ScrollView testID="stats-scroll" axes="horizontal" showsIndicators={false}>
      <HStack spacing={12} alignment="top">
        {tiles}
      </HStack>
    </ScrollView>
  );
}
