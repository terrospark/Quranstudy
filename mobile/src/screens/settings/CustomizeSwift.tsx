import { router } from 'expo-router';
import { Button, Image, Picker, RNHostView, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, disabled, foregroundStyle, frame, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { AccentSwatches } from '../../features/settings/AccentSwatches';
import { LookPreviewCard } from '../../features/settings/LookPreviewCard';
import { APPEARANCES, FAMILIES, glassOptions } from '../../features/settings/options';
import { PRESET_IDS, presetLabel } from '../../features/settings/presets';
import { useLookDraft } from '../../features/settings/useLookDraft';
import { LookPreview } from '../../theme/look';
import { useJariya } from '../../theme/theme';
import { SwiftScreen, swiftFont } from '../../ui/swift';
import { Choice, Group, SwiftRow } from './SettingsSwift';

function Segmented<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (v: V) => void;
}) {
  return (
    <Picker
      label={label}
      selection={value}
      onSelectionChange={(v) => onChange(v as V)}
      modifiers={[pickerStyle('segmented'), accessibilityLabel(label), frame({ maxWidth: Infinity, minHeight: 44 })]}
    >
      {options.map((o) => (
        <Text key={o.value} modifiers={[tag(o.value), swiftFont('uiMedium', 15)]}>
          {o.label}
        </Text>
      ))}
    </Picker>
  );
}

/** The Customise screen in SwiftUI: same draft, preview and Apply as CustomizeNative. */
export function CustomizeSwift() {
  const j = useJariya();
  const { draft, dirty, preset, set, pick, apply, undo } = useLookDraft();

  return (
    <SwiftScreen title={copy.customizeTitle} column="narrow" pushed testID="customize-swift">
      <Group title={copy.customizePreview}>
        <RNHostView matchContents>
          <LookPreview look={draft}>
            <LookPreviewCard />
          </LookPreview>
        </RNHostView>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{copy.customizePreviewNote}</Text>
        <Button
          label={dirty ? copy.customizeApply : copy.customizeApplied}
          onPress={apply}
          modifiers={[tint(j.buttonFill), disabled(!dirty), frame({ maxWidth: Infinity, minHeight: 44 })]}
        />
        {dirty ? <Button label={copy.customizeUndo} onPress={undo} modifiers={[tint(j.accent), frame({ minHeight: 44 })]} /> : null}
      </Group>

      <Group title={copy.customizePresets}>
        {PRESET_IDS.map((id, i) => {
          const { name, hint } = presetLabel(id);
          return (
            <SwiftRow
              key={id}
              icon="star"
              label={name}
              subtitle={hint}
              onPress={() => pick(id)}
              last={i === PRESET_IDS.length - 1}
              trailing={preset === id ? <Image systemName="checkmark" size={17} color={j.accent} /> : undefined}
            />
          );
        })}
      </Group>

      <Group title={copy.settingsAppearance}>
        <Choice label={copy.settingsTheme}>
          <Segmented label={copy.settingsTheme} options={FAMILIES} value={draft.family} onChange={(v) => set('family', v)} />
        </Choice>
        <Choice label={copy.settingsMode}>
          <Segmented label={copy.settingsMode} options={APPEARANCES} value={draft.appearance} onChange={(v) => set('appearance', v)} />
        </Choice>
        <Choice label={copy.settingsGlass} last>
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.muted)]}>{copy.settingsGlassHint}</Text>
          <Segmented label={copy.settingsGlass} options={glassOptions()} value={draft.glass} onChange={(v) => set('glass', v)} />
        </Choice>
      </Group>

      <Group title={copy.customizeAccent}>
        <VStack>
          <RNHostView matchContents>
            <AccentSwatches value={draft.accent} onChange={(id) => set('accent', id)} />
          </RNHostView>
        </VStack>
      </Group>

      <Group title={copy.customizeInterface}>
        <SwiftRow
          icon="sparkle"
          label={copy.settingsHaptics}
          subtitle={copy.settingsHapticsHint}
          trailing={<Toggle isOn={draft.haptics} onIsOnChange={(v) => set('haptics', v)} modifiers={[tint(j.accent), accessibilityLabel(copy.settingsHaptics)]} />}
        />
        <SwiftRow
          icon="journey"
          label={copy.settingsShowStats}
          subtitle={copy.settingsShowStatsHint}
          last
          trailing={<Toggle isOn={draft.showStats} onIsOnChange={(v) => set('showStats', v)} modifiers={[tint(j.accent), accessibilityLabel(copy.settingsShowStats)]} />}
        />
      </Group>

      <Group title={copy.customizeReading}>
        <SwiftRow icon="book" label={copy.customizeMushafStyle} subtitle={copy.customizeMushafStyleHint} onPress={() => router.push('/mushaf-style')} last />
      </Group>
    </SwiftScreen>
  );
}
