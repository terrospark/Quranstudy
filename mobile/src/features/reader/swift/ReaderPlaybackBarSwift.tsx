import { Button, Host, HStack, Image, ProgressView, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  background,
  buttonBorderShape,
  buttonStyle,
  cornerRadius,
  disabled as disabledModifier,
  foregroundStyle,
  frame,
  padding,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { router } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { usePlayer } from '../../../audio/player';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { usePlayAction } from '../usePlayAction';
import { useNowPlayingMeta } from '../useNowPlayingMeta';

interface Props {
  chapter: number;
  visibleVerse: () => number | null;
  collapsed?: boolean;
  onExpand?: () => void;
}

/** SwiftUI counterpart to the single raised-paper reader playback bar. */
export function ReaderPlaybackBarSwift({ chapter, visibleVerse, collapsed = false, onExpand }: Props) {
  const j = useJariya();
  const { width } = useWindowDimensions();
  const { play, mine, playing, loading, disabled, error, retry, index, total } = usePlayAction(chapter, visibleVerse);
  const reciterName = useNowPlayingMeta(chapter).reciterName ?? 'Choose reciter';
  const verseKey = usePlayer((s) => (s.chapter === chapter ? s.verseKey : null));
  const shownVerse = verseKey ?? (visibleVerse() ? `${chapter}:${visibleVerse()}` : `${chapter}:—`);
  const fraction = index >= 0 && total > 0 ? (index + 1) / total : 0;
  const barHeight = collapsed ? 52 : error && !mine ? 90 : 68;
  const controlsHeight = collapsed ? 50 : error && !mine ? 88 : 64;

  return (
    <Host
      testID="swiftui-playback-bar"
      style={{ width: collapsed ? 236 : width, height: barHeight }}
      colorScheme={j.dark ? 'dark' : 'light'}
      seedColor={j.accent}
    >
      <VStack spacing={0} modifiers={[frame({ width: collapsed ? 236 : width, height: barHeight }), background(j.card), cornerRadius(14)]}>
        {!collapsed && <ProgressView
          value={fraction}
          modifiers={[
            tint(j.accent),
            frame({ width: width - 2, height: 2 }),
            accessibilityLabel('Playback progress'),
            accessibilityValue(`${Math.round(fraction * 100)}%`),
          ]}
        />}
        <HStack spacing={collapsed ? 4 : 12} alignment="center" modifiers={[frame({ width: collapsed ? 236 : width, height: controlsHeight }), padding({ horizontal: 12 })]}>
          <Button
            onPress={disabled ? undefined : play}
            modifiers={[
              buttonStyle('borderedProminent'),
              buttonBorderShape('circle'),
              tint(j.buttonFill),
              accessibilityLabel(loading ? 'Loading' : playing ? copy.pause : copy.play),
              disabledModifier(disabled),
            ]}
          >
            <Image systemName={playing ? 'pause.fill' : 'play.fill'} size={17} color={j.buttonInk} />
          </Button>
          <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: Infinity })]}>
            <Text modifiers={[foregroundStyle(j.ink), accessibilityLabel(shownVerse)]}>{shownVerse}</Text>
            {!collapsed && error && !mine ? (
              <HStack spacing={4} alignment="center">
                <Text modifiers={[foregroundStyle(j.soft), frame({ maxWidth: Infinity }), accessibilityLabel(copy.errorAudio)]}>
                  {copy.errorAudio}
                </Text>
                <Button
                  onPress={retry}
                  modifiers={[buttonStyle('plain'), accessibilityLabel('Try again'), frame({ width: 44, height: 44 })]}
                >
                  <Text modifiers={[foregroundStyle(j.accent)]}>Retry</Text>
                </Button>
              </HStack>
            ) : !collapsed && <Button
              onPress={() => router.push('/reader/reciter')}
              modifiers={[buttonStyle('plain'), accessibilityLabel(`Reciter: ${reciterName}`)]}
            >
              <Text modifiers={[foregroundStyle(j.soft), frame({ maxWidth: Infinity })]}>{reciterName}</Text>
            </Button>}
          </VStack>
          {collapsed ? (
            <Button onPress={onExpand} modifiers={[buttonStyle('plain'), accessibilityLabel('Show playback controls'), frame({ width: 44, height: 44 })]}>
              <Image systemName="chevron.up" size={18} color={j.soft} />
            </Button>
          ) : <Button
            onPress={() => router.push('/reader/playback')}
            modifiers={[buttonStyle('plain'), accessibilityLabel('Playback options')]}
          >
            <Image systemName="slider.horizontal.3" size={18} color={j.soft} />
          </Button>}
        </HStack>
      </VStack>
    </Host>
  );
}
