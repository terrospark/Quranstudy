import { Button, Circle, Divider, HStack, Slider, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  accessibilityLabel,
  accessibilityValue,
  buttonStyle,
  foregroundStyle,
  frame,
  padding,
  strokeBorder,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { SwiftCard, SwiftSectionLabel, swiftFont } from '../../../ui/swift';
import { contrastRatio, hexToHsb, resolvePrayerColours, type HsbColour, type PrayerColourSlot } from '../../prayer/colours';
import { usePrayerSettings } from '../../prayer/settings';

const SLOTS: { slot: PrayerColourSlot; label: string }[] = [
  { slot: 'accent', get label() { return copy.prayerColourAccent; } },
  { slot: 'highlight', get label() { return copy.prayerColourHighlight; } },
  { slot: 'text', get label() { return copy.prayerColourText; } },
];

const SLIDERS: {
  key: keyof HsbColour;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
}[] = [
  { key: 'h', get label() { return copy.prayerColourHue; }, min: 0, max: 360, step: 1, format: (value) => `${Math.round(value)}°` },
  { key: 's', get label() { return copy.prayerColourSaturation; }, min: 0, max: 1, step: 0.01, format: (value) => `${Math.round(value * 100)}%` },
  { key: 'b', get label() { return copy.prayerColourBrightness; }, min: 0, max: 1, step: 0.01, format: (value) => `${Math.round(value * 100)}%` },
];

function ResetButton({ label, onPress }: { label: string; onPress: () => void }) {
  const j = useJariya();
  return (
    <Button
      onPress={onPress}
      modifiers={[buttonStyle('plain'), accessibilityLabel(label), frame({ minWidth: 44, minHeight: 44 })]}
    >
      <Text modifiers={[swiftFont('uiMedium', 14), foregroundStyle(j.accent)]}>{label}</Text>
    </Button>
  );
}

/** The prayer colour controls rendered entirely in the Settings screen's SwiftUI host. */
export function PrayerColoursSwift() {
  const j = useJariya();
  const settings = usePrayerSettings();
  const themeColours = { accent: j.accent, highlight: j.surface, text: j.ink };
  const resolved = resolvePrayerColours(settings.colours, themeColours);
  const lowContrast = contrastRatio(resolved.text, j.card) < 3;

  return (
    <VStack alignment="leading" spacing={8}>
      <SwiftSectionLabel>{copy.prayerColours}</SwiftSectionLabel>
      <SwiftCard>
        {SLOTS.map(({ slot, label }, index) => {
          const colour = settings.colours[slot] ?? hexToHsb(themeColours[slot]);
          return (
            <VStack key={slot} alignment="leading" spacing={6} modifiers={[padding({ top: 8 })]}>
              <HStack spacing={10} alignment="center" modifiers={[frame({ minHeight: 44 })]}>
                <Circle
                  modifiers={[
                    frame({ width: 24, height: 24 }),
                    foregroundStyle(resolved[slot]),
                    strokeBorder({ content: j.cardBorder, style: { lineWidth: 1 }, shape: 'circle' }),
                  ]}
                />
                <Text modifiers={[swiftFont('uiMedium', 16), foregroundStyle(j.ink)]}>{label}</Text>
                <Spacer />
                <ResetButton label={copy.prayerColourReset(label)} onPress={() => settings.resetColour(slot)} />
              </HStack>
              {SLIDERS.map(({ key, label: adjustment, ...range }) => (
                <VStack key={key} alignment="leading" spacing={0}>
                  <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>
                    {`${adjustment} · ${range.format(colour[key])}`}
                  </Text>
                  <Slider
                    value={colour[key]}
                    min={range.min}
                    max={range.max}
                    step={range.step}
                    onValueChange={(value) => settings.setColour(slot, { ...colour, [key]: value })}
                    modifiers={[
                      frame({ minHeight: 44 }),
                      tint(j.accent),
                      accessibilityLabel(copy.prayerColourSlider(label, adjustment)),
                      accessibilityValue(range.format(colour[key])),
                    ]}
                  />
                </VStack>
              ))}
              {slot === 'text' && lowContrast ? (
                <Text
                  modifiers={[
                    swiftFont('uiMedium', 13),
                    foregroundStyle(j.error),
                    accessibilityLabel(copy.prayerColourLowContrast),
                  ]}
                >
                  {copy.prayerColourLowContrast}
                </Text>
              ) : null}
              {index < SLOTS.length - 1 ? <Divider modifiers={[padding({ top: 4 })]} /> : null}
            </VStack>
          );
        })}
        <HStack alignment="center" modifiers={[frame({ minHeight: 48 })]}>
          <Spacer />
          <ResetButton label={copy.prayerColourResetAll} onPress={settings.resetColours} />
        </HStack>
      </SwiftCard>
    </VStack>
  );
}
