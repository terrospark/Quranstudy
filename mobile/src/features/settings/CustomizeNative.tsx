import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { copy } from '../../copy';
import { LookPreview } from '../../theme/look';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle } from '../../ui/LargeTitle';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { ActionButton } from '../../ui/primitives/ActionButton';
import { Card } from '../../ui/primitives/Card';
import { SectionLabel } from '../../ui/primitives/EditorialText';
import { Row } from '../../ui/primitives/Row';
import { LookPreviewCard } from './LookPreviewCard';
import { APPEARANCES, FAMILIES, glassOptions } from './options';
import { AccentSwatches } from './AccentSwatches';
import { PRESET_IDS, presetLabel } from './presets';
import { useLookDraft } from './useLookDraft';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionLabel style={styles.sectionTitle}>{title}</SectionLabel>
      <Card>{children}</Card>
    </View>
  );
}

/** One home for every appearance choice, with a live preview: nothing is saved until Apply. */
export function CustomizeNative() {
  const j = useJariya();
  const { draft, dirty, preset, set, pick, apply, undo } = useLookDraft();

  return (
    <LargeTitle
      title={copy.customizeTitle}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ {copy.settingsTitle}</Text>
        </Pressable>
      }
    >
      <View style={styles.stack}>
        <View style={styles.section}>
          <SectionLabel style={styles.sectionTitle}>{copy.customizePreview}</SectionLabel>
          <LookPreview look={draft}>
            <LookPreviewCard />
          </LookPreview>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
            {copy.customizePreviewNote}
          </Text>
          <View style={styles.actions}>
            <ActionButton label={dirty ? copy.customizeApply : copy.customizeApplied} variant="filled" onPress={apply} disabled={!dirty} />
            {dirty ? <ActionButton label={copy.customizeUndo} variant="plain" onPress={undo} /> : null}
          </View>
        </View>

        <View style={styles.section}>
          <SectionLabel style={styles.sectionTitle}>{copy.customizePresets}</SectionLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presets}>
            <View accessibilityRole="radiogroup" accessibilityLabel={copy.customizePresets} style={styles.presetRow}>
              {PRESET_IDS.map((id) => {
                const { name, hint } = presetLabel(id);
                const on = preset === id;
                return (
                  <Pressable
                    key={id}
                    testID={`preset-${id}`}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${name}, ${hint}`}
                    onPress={() => pick(id)}
                    style={[styles.preset, { backgroundColor: on ? j.tintFill : j.card, borderColor: on ? j.accent : j.cardBorder }]}
                  >
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.presetName, { color: on ? j.tintInk : j.ink }]}>
                      {name}
                    </Text>
                    <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.presetHint, { color: j.soft }]}>
                      {hint}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>

        <Section title={copy.settingsAppearance}>
          <Row icon="palette" label={copy.settingsTheme} last />
          <View style={styles.control}>
            <SegmentedControl label={copy.settingsTheme} hideLabel options={FAMILIES} value={draft.family} onChange={(v) => set('family', v)} />
          </View>
          <Row icon="mode" label={copy.settingsMode} last />
          <View style={styles.control}>
            <SegmentedControl label={copy.settingsMode} hideLabel options={APPEARANCES} value={draft.appearance} onChange={(v) => set('appearance', v)} />
          </View>
          <Row icon="glass" label={copy.settingsGlass} subtitle={copy.settingsGlassHint} last />
          <View style={styles.control}>
            <SegmentedControl label={copy.settingsGlass} hideLabel options={glassOptions()} value={draft.glass} onChange={(v) => set('glass', v)} />
          </View>
        </Section>

        <Section title={copy.customizeAccent}>
          <AccentSwatches value={draft.accent} onChange={(id) => set('accent', id)} />
        </Section>

        <Section title={copy.customizeInterface}>
          <Row
            icon="sparkle"
            label={copy.settingsHaptics}
            subtitle={copy.settingsHapticsHint}
            trailing={
              <Switch accessibilityLabel={copy.settingsHaptics} value={draft.haptics} onValueChange={(v) => set('haptics', v)} trackColor={{ true: j.accent, false: j.ringTrack }} />
            }
          />
          <Row
            icon="journey"
            label={copy.settingsShowStats}
            subtitle={copy.settingsShowStatsHint}
            last
            trailing={
              <Switch accessibilityLabel={copy.settingsShowStats} value={draft.showStats} onValueChange={(v) => set('showStats', v)} trackColor={{ true: j.accent, false: j.ringTrack }} />
            }
          />
        </Section>

        <Section title={copy.customizeReading}>
          <Row icon="book" label={copy.customizeMushafStyle} subtitle={copy.customizeMushafStyleHint} onPress={() => router.push('/mushaf-style')} last />
        </Section>
      </View>
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20 },
  backText: { fontFamily: font.uiMedium, fontSize: 17 },
  stack: { gap: 16, paddingHorizontal: 20, paddingTop: 4, paddingBottom: 32 },
  section: { gap: 8 },
  sectionTitle: { paddingHorizontal: 4 },
  note: { fontFamily: font.ui, fontSize: 13, paddingHorizontal: 4 },
  actions: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  presets: { paddingRight: 8 },
  presetRow: { flexDirection: 'row', gap: 10 },
  preset: { width: 150, minHeight: 76, borderRadius: 18, borderWidth: 1.5, padding: 12, gap: 4 },
  presetName: { fontFamily: font.uiSemiBold, fontSize: 15 },
  presetHint: { fontFamily: font.ui, fontSize: 12, lineHeight: 16 },
  control: { paddingHorizontal: 16, paddingBottom: 12 },
});
