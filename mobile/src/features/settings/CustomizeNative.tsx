import { router } from '../../navigation/router';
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
import { Column } from '../../ui/primitives/Column';
import { SectionLabel } from '../../ui/primitives/EditorialText';
import { Row } from '../../ui/primitives/Row';
import { LookPreviewCard } from './LookPreviewCard';
import { APPEARANCES, FAMILIES, glassOptions } from './options';
import { AccentSwatches } from './AccentSwatches';
import { PRESET_IDS, presetLabel } from './presets';
import { KhatmahStylePreview } from './KhatmahStylePreview';
import { khatmahStyleOptions, readTabOptions, sessionFromOption, sessionOptions, useStudyPrefs, type KhatmahStyle } from './studyPrefs';
import { useLookDraft } from './useLookDraft';
import { usePaperSubtitle } from './paperSubtitle';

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
  const paperSubtitle = usePaperSubtitle();
  const j = useJariya();
  const { draft, dirty, preset, set, pick, apply, undo } = useLookDraft();

  return (
    <LargeTitle
      title={copy.customizeTitle}
      top={
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={leave} style={styles.back}>
          <Text style={[styles.backText, { color: j.accent }]}>‹ Back</Text>
        </Pressable>
      }
    >
      <Column wide style={styles.stack}>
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
          <View style={styles.accent}>
            <AccentSwatches value={draft.accent} onChange={(id) => set('accent', id)} />
          </View>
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
          <Row icon="book" label={copy.customizeMushafStyle} subtitle={paperSubtitle} onPress={() => router.push('/mushaf-style')} last />
        </Section>

        <StudySections />
      </Column>
    </LargeTitle>
  );
}

/** Study preferences: they save the moment they change, so they sit outside the preview and Apply. */
function StudySections() {
  const j = useJariya();
  const prefs = useStudyPrefs();
  const track = { true: j.accent, false: j.ringTrack };
  return (
    <>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
        {copy.customizeStudyNote}
      </Text>
      <Section title={copy.customizeReadTab}>
        <Row icon="book" label={copy.customizeOpensOn} last />
        <View style={styles.control}>
          <SegmentedControl label={copy.customizeOpensOn} hideLabel options={readTabOptions()} value={prefs.readTab} onChange={prefs.setReadTab} />
        </View>
        <Row
          icon="sparkle"
          label={copy.customizeArabicNames}
          subtitle={copy.customizeArabicNamesHint}
          last
          trailing={<Switch accessibilityLabel={copy.customizeArabicNames} value={prefs.arabicNames} onValueChange={prefs.setArabicNames} trackColor={track} />}
        />
      </Section>
      <Section title={copy.customizeKhatmah}>
        <Row icon="book" label={copy.customizeKhatmah} subtitle={copy.customizeKhatmahHint} last />
        <View style={styles.control}>
          <KhatmahStylePreview style={prefs.khatmahStyle} />
          <SegmentedControl
            label={copy.customizeKhatmah}
            hideLabel
            options={khatmahStyleOptions()}
            value={prefs.khatmahStyle}
            onChange={(v) => prefs.setKhatmahStyle(v as KhatmahStyle)}
          />
        </View>
        <Row
          icon="target"
          label={copy.customizeKhatmahDetails}
          subtitle={copy.customizeKhatmahDetailsHint}
          last
          trailing={<Switch accessibilityLabel={copy.customizeKhatmahDetails} value={prefs.khatmahDetails} onValueChange={prefs.setKhatmahDetails} trackColor={track} />}
        />
      </Section>
      <Section title={copy.customizeWords}>
        <Row icon="target" label={copy.customizeSessionLength} subtitle={copy.customizeSessionHint} last />
        <View style={styles.control}>
          <SegmentedControl
            label={copy.customizeSessionLength}
            hideLabel
            options={sessionOptions()}
            value={String(prefs.sessionLength)}
            onChange={(v) => prefs.setSessionLength(sessionFromOption(v))}
          />
        </View>
      </Section>
      <Section title={copy.customizeGrammar}>
        <Row
          icon="book"
          label={copy.customizeArabicTerms}
          subtitle={copy.customizeArabicTermsHint}
          last
          trailing={<Switch accessibilityLabel={copy.customizeArabicTerms} value={prefs.arabicTerms} onValueChange={prefs.setArabicTerms} trackColor={track} />}
        />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  back: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  backText: { fontFamily: font.uiSemiBold, fontSize: 16 },
  stack: { gap: 16, paddingTop: 4 },
  section: { gap: 8 },
  sectionTitle: { marginHorizontal: 8 },
  note: { fontFamily: font.ui, fontSize: 13, marginHorizontal: 8 },
  actions: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  accent: { paddingHorizontal: 10, paddingVertical: 12 },
  presets: { paddingRight: 8 },
  presetRow: { flexDirection: 'row', gap: 10 },
  preset: { width: 150, minHeight: 76, borderRadius: 18, borderWidth: 1.5, padding: 12, gap: 4 },
  presetName: { fontFamily: font.uiSemiBold, fontSize: 15 },
  presetHint: { fontFamily: font.ui, fontSize: 12, lineHeight: 16 },
  control: { paddingHorizontal: 16, paddingBottom: 14 },
});
