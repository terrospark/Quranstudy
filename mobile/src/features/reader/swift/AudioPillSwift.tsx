import { memo } from 'react';
import { Button, HStack, Image, ProgressView, Text } from '@expo/ui/swift-ui';
import {
  accessibilityElement,
  accessibilityLabel,
  buttonBorderShape,
  buttonStyle,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  lineLimit,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { useWindowDimensions } from 'react-native';
import { useActiveLearnerId } from '../../../api/queries';
import { useReadingStats } from '../../../api/reading';
import { formatClock, useAudioClock } from '../../../audio/clock';
import { copy } from '../../../copy';
import { formatCompact } from '../../../format';
import { useJariya } from '../../../theme/theme';
import { swiftFont } from '../../../ui/swift';
import { usePlayAction } from '../usePlayAction';
import { ChromeHost } from './chrome';

const HEIGHT = 56;
/** The pill's side margins in the reader. */
const MARGIN = 12;

interface Props {
  chapter: number;
  /** The first ayah on screen, or null; it picks where "from this ayah" starts. */
  visibleVerse: () => number | null;
  /** One round play button at the edge, while the reader scrolls the text down. */
  collapsed?: boolean;
}

/**
 * Only this leaf subscribes to the ticking clock, with a selector that returns the formatted
 * string: the store updates ~2x a second, but the text changes only once a second, so the pill
 * (button, progress, points and all the native modifier arrays) no longer re-renders on every tick.
 */
const ClockText = memo(function ClockText({ active, color }: { active: boolean; color: string }) {
  const text = useAudioClock((s) =>
    active ? `${formatClock(s.positionMs)} / ${formatClock(s.durationMs)}` : '0:00 / 0:00',
  );
  return <Text modifiers={[swiftFont('ui', 12), foregroundStyle(color), lineLimit(1)]}>{text}</Text>;
});

/** The audio pill with native controls: play or pause, how far through, the ayah's clock and the points. */
export const AudioPillSwift = memo(function AudioPillSwift({ chapter, visibleVerse, collapsed }: Props) {
  const j = useJariya();
  const { play, playing, loading, mine, index, total, disabled } = usePlayAction(chapter, visibleVerse);
  const { width } = useWindowDimensions();
  const points = useReadingStats(useActiveLearnerId()).data?.points ?? null;
  const label = loading ? 'Loading' : playing ? copy.pause : copy.play;
  const fraction = mine && index >= 0 && total > 0 ? (index + 1) / total : 0;

  if (collapsed) {
    return (
      <ChromeHost height={52} width={52} radius={26}>
        <Button
          onPress={disabled ? undefined : play}
          modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('circle'), tint(j.buttonFill), accessibilityLabel(label), disabledModifier(disabled)]}
      >
          <Image systemName={playing ? 'pause.fill' : 'play.fill'} size={17} color={j.buttonInk} />
        </Button>
      </ChromeHost>
    );
  }

  return (
    <ChromeHost height={HEIGHT} width={width - 2 * MARGIN} radius={28} spacing={10}>
      <Button
        onPress={disabled ? undefined : play}
        modifiers={[buttonStyle('borderedProminent'), buttonBorderShape('circle'), tint(j.buttonFill), accessibilityLabel(label), disabledModifier(disabled)]}
      >
        <Image systemName={playing ? 'pause.fill' : 'play.fill'} size={17} color={j.buttonInk} />
      </Button>
      <ProgressView value={fraction} modifiers={[tint(j.accent), frame({ maxWidth: Infinity }), accessibilityLabel(copy.surahProgress)]} />
      <ClockText active={mine} color={j.soft} />
      {points !== null ? (
        <HStack spacing={4} alignment="center" modifiers={[accessibilityElement('ignore'), accessibilityLabel(`${formatCompact(points)}${copy.pointsSuffix}`)]}>
          <Image systemName="star.fill" size={13} color={j.goldText} />
          <Text modifiers={[swiftFont('uiSemiBold', 13), foregroundStyle(j.ink)]}>{formatCompact(points)}</Text>
        </HStack>
      ) : null}
    </ChromeHost>
  );
});
