import { router } from '../../../navigation/router';
import { HStack, Image, Slider, Spacer, Text } from '@expo/ui/swift-ui';
import { accessibilityAddTraits, accessibilityLabel, accessibilityValue, foregroundStyle, lineLimit, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { snapToStep } from '../../../ui/native/Slider';
import { SwiftButton, SwiftCard, SwiftChips, SwiftSheet, SwiftStepper, swiftFont } from '../../../ui/swift';
import {
  AUTO_ADVANCE,
  RANGES,
  RATES,
  REPEAT_AYAH,
  REPEAT_RANGE,
  SLEEP_TIMER_OPTIONS,
  TRANSLATION_AUDIO,
  usePlaybackSheet,
} from '../usePlaybackSheet';

const SPEED = { min: 0.5, max: 2, step: 0.25 };

/** The playback sheet in SwiftUI: position, reciter, what to play, speed, repeat, and Play or Pause. */
export function PlaybackSheetSwift() {
  const j = useJariya();
  const s = usePlaybackSheet();
  return (
    <SwiftSheet testID="playback-sheet-swift">
      <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink), accessibilityAddTraits(['isHeader'])]}>{copy.listen}</Text>
      {s.surahName ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{copy.listenSubtitle(s.surahName)}</Text> : null}
      {s.positionLine ? <Text modifiers={[swiftFont('ui', 14), foregroundStyle(j.soft)]}>{s.positionLine}</Text> : null}

      <SwiftCard compact onPress={() => router.push('/reader/reciter')} label={`${copy.reciter}, ${s.reciterName}`}>
        <HStack spacing={12} alignment="center">
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.muted)]}>{copy.reciter}</Text>
          <Spacer />
          <Text modifiers={[swiftFont('ui', 16), foregroundStyle(j.ink), lineLimit(1)]}>{s.reciterName}</Text>
          <Image systemName="chevron.forward" size={13} color={j.soft} />
        </HStack>
      </SwiftCard>

      <SwiftChips label={copy.playRange} options={RANGES} value={s.range} onChange={s.chooseRange} />
      {s.range === 'custom' && s.count > 0 ? (
        <>
          <SwiftStepper label={copy.fromAyah} value={s.bounds.first + 1} min={1} max={s.bounds.last + 1} onChange={s.setFrom} />
          <SwiftStepper label={copy.toAyah} value={s.bounds.last + 1} min={s.bounds.first + 1} max={s.count} onChange={s.setTo} />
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

      <SwiftChips
        label={copy.translationAudio}
        options={TRANSLATION_AUDIO}
        value={s.prefs.translationAudio ? 'on' : 'off'}
        onChange={(v) => s.choosePrefs({ translationAudio: v === 'on' })}
      />
      {s.prefs.translationAudio ? (
        <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{copy.translationAudioCredit}</Text>
      ) : null}

      <SwiftChips
        label={copy.autoAdvanceSurah}
        options={AUTO_ADVANCE}
        value={s.prefs.autoAdvance ? 'on' : 'off'}
        onChange={(v) => s.choosePrefs({ autoAdvance: v === 'on' })}
      />

      <SwiftChips
        label={copy.sleepTimer}
        options={SLEEP_TIMER_OPTIONS}
        value={s.sleepTimer}
        onChange={s.setSleepTimer}
      />

      <SwiftButton label={s.primaryLabel} disabled={s.primaryDisabled} onPress={s.press} />
    </SwiftSheet>
  );
}
