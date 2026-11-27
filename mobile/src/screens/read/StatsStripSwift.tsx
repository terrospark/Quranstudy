import type { ReactNode } from 'react';
import { Circle, Divider, HStack, Image, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, background, clipShape, foregroundStyle, frame, lineLimit, minimumScaleFactor, strokeBorder } from '@expo/ui/swift-ui/modifiers';
import type { SFSymbol } from 'sf-symbols-typescript';
import { TOTAL_AYAT } from '../../api/types';
import { copy } from '../../copy';
import type { WeekDay } from '../../features/read/weekDays';
import { formatCompact, formatDuration, formatPercent } from '../../format';
import { useJariya } from '../../theme/theme';
import { useLayout } from '../../ui/primitives/useLayout';
import { SwiftCard, swiftFont } from '../../ui/swift';

type Props = { streak: number; week: WeekDay[]; points: number | null; seconds: number; ayatRead: number };

function Tile({ icon, color, value, caption, hug }: { icon: SFSymbol; color: string; value: string; caption: string; hug?: boolean }) {
  const j = useJariya();
  return (
    <SwiftCard compact hug={hug}>
      <HStack spacing={8} alignment="center">
        <Image systemName={icon} size={18} color={color} />
        <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), lineLimit(1)]}>{value}</Text>
      </HStack>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), lineLimit(1)]}>{caption}</Text>
    </SwiftCard>
  );
}

/** One stat column inside the summary card: a tinted icon, the value, a one-line caption. */
function StatColumn({ icon, value, caption }: { icon: SFSymbol; value: string; caption: string }) {
  const j = useJariya();
  return (
    <VStack spacing={6} alignment="center" modifiers={[frame({ maxWidth: Infinity }), accessibilityLabel(`${caption}: ${value}`)]}>
      <ZStack alignment="center" modifiers={[frame({ width: 36, height: 36 }), background(j.tintFill), clipShape('circle')]}>
        <Image systemName={icon} size={16} color={j.tintInk} />
      </ZStack>
      <Text modifiers={[swiftFont('uiSemiBold', 17), foregroundStyle(j.ink), lineLimit(1), minimumScaleFactor(0.7)]}>{value}</Text>
      <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted), lineLimit(1), minimumScaleFactor(0.7)]}>{caption}</Text>
    </VStack>
  );
}

/** Seven circles: done = accent with a check, today = outlined in the accent, rest and missed = quiet with the letter. */
export function WeekCirclesSwift({ days, spread }: { days: WeekDay[]; spread?: boolean }) {
  const j = useJariya();
  return (
    <HStack spacing={spread ? 0 : 6} modifiers={spread ? [frame({ maxWidth: Infinity })] : []}>
      {days.map((d) => {
        const fill = d.status === 'done' ? j.accent : d.status === 'today' ? j.tintFill : j.track;
        return (
          <HStack key={d.date} modifiers={spread ? [frame({ maxWidth: Infinity })] : []}>
          <ZStack alignment="center" modifiers={[frame({ width: 30, height: 30 }), accessibilityLabel(`${d.name}, ${d.status}`)]}>
            <Circle
              modifiers={[
                foregroundStyle(fill),
                ...(d.status === 'today' ? [strokeBorder({ content: j.accent, style: { lineWidth: 1.5 }, shape: 'circle' })] : []),
              ]}
            />
            {d.status === 'done' ? (
              <Image systemName="checkmark" size={12} color={j.buttonInk} />
            ) : (
              <Text modifiers={[swiftFont('uiMedium', 12), foregroundStyle(d.status === 'today' ? j.tintInk : j.soft)]}>{d.letter}</Text>
            )}
          </ZStack>
          </HStack>
        );
      })}
    </HStack>
  );
}

/** Streak, the week, ayat read, time read and % completed; a stacked block on phones, one row on tablets. */
export function StatsStripSwift({ streak, week, seconds, ayatRead }: Props) {
  const j = useJariya();
  const { isTablet } = useLayout();
  const ayatValue = formatCompact(ayatRead);
  const timeValue = formatDuration(seconds);
  const doneValue = formatPercent(ayatRead, TOTAL_AYAT);
  if (!isTablet) {
    // Phone: one summary card, the week on top and four stats under a divider. Nothing scrolls sideways.
    return (
      <SwiftCard testID="stats-block">
        <VStack spacing={14} alignment="leading">
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>{copy.statThisWeek}</Text>
          <WeekCirclesSwift days={week} spread />
          <Divider />
          <HStack spacing={4} alignment="top">
            <StatColumn icon="flame.fill" value={streak > 0 ? String(streak) : '–'} caption={copy.statStreak} />
            <StatColumn icon="text.book.closed.fill" value={ayatValue} caption={copy.statAyat} />
            <StatColumn icon="clock.fill" value={timeValue} caption={copy.statTime} />
            <StatColumn icon="checkmark.seal.fill" value={doneValue} caption={copy.statCompleted} />
          </HStack>
        </VStack>
      </SwiftCard>
    );
  }
  const hug = false;
  const tiles: ReactNode[] = [
    <Tile key="streak" icon="flame.fill" color={j.tintInk} value={streak > 0 ? String(streak) : '–'} caption={copy.statStreak} hug={hug} />,
    <SwiftCard key="week" compact hug={hug}>
      <WeekCirclesSwift days={week} />
    </SwiftCard>,
    <Tile key="ayat" icon="text.book.closed.fill" color={j.tintInk} value={ayatValue} caption={copy.statAyat} hug={hug} />,
    <Tile key="time" icon="clock.fill" color={j.tintInk} value={timeValue} caption={copy.statTime} hug={hug} />,
    <Tile key="done" icon="checkmark.seal.fill" color={j.tintInk} value={doneValue} caption={copy.statCompleted} hug={hug} />,
  ];
  return (
    <HStack testID="stats-row" spacing={12} alignment="top">
      {tiles}
    </HStack>
  );
}
