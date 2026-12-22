import { router } from '../../navigation/router';
import { Button, HStack, Image, Picker, Text, Toggle, VStack } from '@expo/ui/swift-ui';
import { accessibilityLabel, foregroundStyle, frame, pickerStyle, tag, tint } from '@expo/ui/swift-ui/modifiers';
import { copy } from '../../copy';
import { AccentSwatches } from '../../features/settings/AccentSwatches';
import { LookPreviewCard } from '../../features/settings/LookPreviewCard';
import { APPEARANCES, glassOptions } from '../../features/settings/options';
import { PRESET_IDS, presetLabel } from '../../features/settings/presets';
import { KhatmahStylePreview } from '../../features/settings/KhatmahStylePreview';
import { khatmahStyleOptions, readTabOptions, sessionFromOption, sessionOptions, useStudyPrefs, type KhatmahStyle } from '../../features/settings/studyPrefs';
import { ThemeSwatches } from '../../features/settings/ThemeSwatches';
import { useLookDraft } from '../../features/settings/useLookDraft';
import { LookPreview } from '../../theme/look';
import { useJariya } from '../../theme/theme';
import { SwiftButton, SwiftRNHostView, SwiftScreen, SwiftSectionLabel, swiftFont } from '../../ui/swift';
import { Choice, Group, SwiftRow } from './SettingsSwift';
import { usePaperSubtitle } from '../../features/settings/paperSubtitle';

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
  const paperSubtitle = usePaperSubtitle();
  const j = useJariya();
  const { draft, dirty, preset, set, pick, apply, undo } = useLookDraft();

  return (
    <SwiftScreen
      title={copy.customizeTitle}
      column="narrow"
      pushed
      testID="customize-swift"
      leading={
        <Button
          label="Back"
          systemImage="chevron.backward"
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/settings'))}
          modifiers={[accessibilityLabel('Back')]}
        />
      }
    >
      {/* The preview is itself a card, so it sits on the page (not inside another card) and fills the column. */}
      <VStack alignment="leading" spacing={8} modifiers={[frame({ maxWidth: Infinity, alignment: 'leading' })]}>
        <SwiftSectionLabel>{copy.customizePreview}</SwiftSectionLabel>
        <SwiftRNHostView>
          <LookPreview look={draft}>
            <LookPreviewCard />
          </LookPreview>
        </SwiftRNHostView>
        <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft), frame({ maxWidth: Infinity, alignment: 'leading' })]}>{copy.customizePreviewNote}</Text>
        <HStack spacing={12} alignment="center">
          <SwiftButton label={dirty ? copy.customizeApply : copy.customizeApplied} onPress={apply} disabled={!dirty} />
          {dirty ? <SwiftButton label={copy.customizeUndo} variant="plain" fill={false} onPress={undo} /> : null}
        </HStack>
      </VStack>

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
          {/* Seven names never fit one segmented control: the colour circles from Settings, on the draft. */}
          <SwiftRNHostView>
            <ThemeSwatches value={draft.family} onChange={(v) => set('family', v)} />
          </SwiftRNHostView>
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
        <SwiftRNHostView>
          <AccentSwatches value={draft.accent} onChange={(id) => set('accent', id)} />
        </SwiftRNHostView>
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
        <SwiftRow icon="book" label={copy.customizeMushafStyle} subtitle={paperSubtitle} onPress={() => router.push('/mushaf-style')} last />
      </Group>

      <StudyGroupsSwift />
    </SwiftScreen>
  );
}

/** Study preferences, saved as they change: outside the look's preview and Apply. */
function StudyGroupsSwift() {
  const j = useJariya();
  const prefs = useStudyPrefs();
  return (
    <>
      <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{copy.customizeStudyNote}</Text>
      <Group title={copy.customizeReadTab}>
        <Choice label={copy.customizeOpensOn}>
          <Segmented label={copy.customizeOpensOn} options={readTabOptions()} value={prefs.readTab} onChange={prefs.setReadTab} />
        </Choice>
        <SwiftRow
          icon="sparkle"
          label={copy.customizeArabicNames}
          subtitle={copy.customizeArabicNamesHint}
          last
          trailing={<Toggle isOn={prefs.arabicNames} onIsOnChange={prefs.setArabicNames} modifiers={[tint(j.accent), accessibilityLabel(copy.customizeArabicNames)]} />}
        />
      </Group>
      <Group title={copy.customizeKhatmah}>
        <SwiftRNHostView>
          <KhatmahStylePreview style={prefs.khatmahStyle} />
        </SwiftRNHostView>
        <Choice label={copy.customizeKhatmahHint}>
          <Segmented label={copy.customizeKhatmah} options={khatmahStyleOptions()} value={prefs.khatmahStyle} onChange={(v) => prefs.setKhatmahStyle(v as KhatmahStyle)} />
        </Choice>
        <SwiftRow
          icon="target"
          label={copy.customizeKhatmahDetails}
          subtitle={copy.customizeKhatmahDetailsHint}
          last
          trailing={<Toggle isOn={prefs.khatmahDetails} onIsOnChange={prefs.setKhatmahDetails} modifiers={[tint(j.accent), accessibilityLabel(copy.customizeKhatmahDetails)]} />}
        />
      </Group>
      <Group title={copy.customizeWords}>
        <Choice label={copy.customizeSessionLength} last>
          <Segmented
            label={copy.customizeSessionLength}
            options={sessionOptions()}
            value={String(prefs.sessionLength)}
            onChange={(v) => prefs.setSessionLength(sessionFromOption(v))}
          />
          <Text modifiers={[swiftFont('ui', 13), foregroundStyle(j.soft)]}>{copy.customizeSessionHint}</Text>
        </Choice>
      </Group>
      <Group title={copy.customizeGrammar}>
        <SwiftRow
          icon="book"
          label={copy.customizeArabicTerms}
          subtitle={copy.customizeArabicTermsHint}
          last
          trailing={<Toggle isOn={prefs.arabicTerms} onIsOnChange={prefs.setArabicTerms} modifiers={[tint(j.accent), accessibilityLabel(copy.customizeArabicTerms)]} />}
        />
      </Group>
    </>
  );
}
