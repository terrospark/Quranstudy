import { router } from 'expo-router';
import { HStack, Image, Slider, Spacer, Text } from '@expo/ui/swift-ui';
import { accessibilityLabel, accessibilityValue, foregroundStyle, lineLimit, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { snapToStep } from '../../../ui/native/Slider';
import { SwiftButton, SwiftCard, SwiftChips, SwiftIconButton, SwiftSheet, swiftFont } from '../../../ui/swift';
import { RANGES, RATES, REPEAT_AYAH, REPEAT_RANGE, usePlaybackSheet } from '../usePlaybackSheet';

const SPEED = { min: 0.5, max: 2, step: 0.25 };

/** "From ayah 3" with a minus and a plus, clamped to `min..max`. */
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const j = useJariya();
  const lower = label.toLowerCase();
  return (
    <HStack spacing={12} alignment="center">
      <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink)]}>{`${label} ${value}`}</Text>
      <Spacer />
      <SwiftIconButton hitArea systemImage="minus" label={`Decrease ${lower}`} disabled={value <= min} onPress={() => onChange(value - 1)} />
      <SwiftIconButton hitArea systemImage="plus" label={`Increase ${lower}`} disabled={value >= max} onPress={() => onChange(value + 1)} />
    </HStack>
  );
}

/** The playback sheet in SwiftUI: position, reciter, what to play, speed, repeat, and Play or Pause. */
export function PlaybackSheetSwift() {
  const j = useJariya();
  const s = usePlaybackSheet();
  return (
    <SwiftSheet testID="playback-sheet-swift">
      {s.positionLine ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{s.positionLine}</Text> : null}

      <SwiftCard compact onPress={() => router.push('/reader/reciter')} label={`${copy.reciter}, ${s.reciterName}`}>
        <HStack spacing={12} alignment="center">
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.muted)]}>{copy.reciter}</Text>
          <Spacer />
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink), lineLimit(1)]}>{s.reciterName}</Text>
          <Image systemName="chevron.right" size={13} color={j.soft} />
        </HStack>
      </SwiftCard>

      <SwiftChips label={copy.playRange} options={RANGES} value={s.range} onChange={s.chooseRange} />
      {s.range === 'custom' && s.count > 0 ? (
        <>
          <Stepper label={copy.fromAyah} value={s.bounds.first + 1} min={1} max={s.bounds.last + 1} onChange={s.setFrom} />
          <Stepper label={copy.toAyah} value={s.bounds.last + 1} min={s.bounds.first + 1} max={s.count} onChange={s.setTo} />
        </>
      ) : null}

      {s.canSetRate ? (
        <>
          <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.muted)]}>{copy.playbackSpeed}</Text>
          <Slider
            value={s.prefs.rate}
            min={SPEED.min}
            max={SPEED.max}
            step={SPEED.step}
            onValueChange={(v) => {
              const rate = snapToStep(v, SPEED);
              if (rate !== s.prefs.rate) s.choosePrefs({ rate });
            }}
            modifiers={[tint(j.accent), accessibilityLabel(copy.playbackSpeed), accessibilityValue(copy.times(s.prefs.rate))]}
          />
          <SwiftChips label={copy.speed} options={RATES} value={s.prefs.rate} onChange={(rate) => s.choosePrefs({ rate })} />
        </>
      ) : null}

      <SwiftChips label={copy.repeatEachAyah} options={REPEAT_AYAH} value={s.prefs.repeatAyah} onChange={(repeatAyah) => s.choosePrefs({ repeatAyah })} />
      <SwiftChips label={copy.repeatTheRange} options={REPEAT_RANGE} value={s.prefs.repeatRange} onChange={(repeatRange) => s.choosePrefs({ repeatRange })} />

      <SwiftButton label={s.primaryLabel} disabled={s.primaryDisabled} onPress={s.press} />
    </SwiftSheet>
  );
}
