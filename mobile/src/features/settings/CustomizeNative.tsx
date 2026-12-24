import { router } from '../../navigation/router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { ThemedSwitch } from '../../ui/ThemedSwitch';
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
import { ThemeSwatches } from './ThemeSwatches';
import { APPEARANCES, glassOptions, trimOptions } from './options';
import { ColourPicker } from './ColourPicker';
import { ColourSwatches } from './ColourSwatches';
import { KhatmahStylePreview } from './KhatmahStylePreview';
import { khatmahStyleOptions, readTabOptions, sessionFromOption, sessionOptions, useStudyPrefs, type KhatmahStyle } from './studyPrefs';
import { useLookDraft } from './useLookDraft';
import { usePaperSubtitle } from './paperSubtitle';
import { BackButton } from '../../ui/BackButton';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <SectionLabel style={styles.sectionTitle}>{title}</SectionLabel>
      <Card>{children}</Card>
    </View>
  );
}

/** Apply and Undo with the draft's own colours beside them. Pinned, so they stay in reach down the page. */
function DraftBar({ draft, dirty, apply, undo }: Pick<ReturnType<typeof useLookDraft>, 'draft' | 'dirty' | 'apply' | 'undo'>) {
  const j = useJariya();
  return (
    <View style={[styles.bar, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <LookPreview look={draft}>
        <DraftDots />
      </LookPreview>
      <View style={styles.actions}>
        {dirty ? <ActionButton label={copy.customizeUndo} variant="plain" onPress={undo} /> : null}
        <ActionButton label={dirty ? copy.customizeApply : copy.customizeApplied} variant="filled" onPress={apply} disabled={!dirty} />
      </View>
    </View>
  );
}

function DraftDots() {
  const j = useJariya();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.dots, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
      {[j.buttonFill, j.tintFill, j.gold].map((colour, i) => (
        <View key={i} style={[styles.dot, { backgroundColor: colour }]} />
      ))}
    </View>
  );
}

/** One colour sets the whole app. A small Today shows the draft; nothing is saved until Apply. */
export function CustomizeNative() {
  const paperSubtitle = usePaperSubtitle();
  const j = useJariya();
  const { draft, dirty, colour, trim, set, setFamily, setColour, dragColour, turn, reset, apply, undo } = useLookDraft();
  const own = draft.family === 'lapis' && !draft.colour && !draft.trim;

  return (
    <LargeTitle title={copy.customizeTitle} top={<BackButton onPress={leave} />} pinned={<DraftBar draft={draft} dirty={dirty} apply={apply} undo={undo} />}>
      <Column wide style={styles.stack}>
        <View style={styles.section}>
          <SectionLabel style={styles.sectionTitle}>{copy.customizePreview}</SectionLabel>
          <LookPreview look={draft}>
            <LookPreviewCard />
          </LookPreview>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
            {copy.customizePreviewNote}
          </Text>
        </View>

        <Section title={copy.customizeColour}>
          <View style={styles.block}>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.soft }]}>
              {copy.customizeColourHint}
            </Text>
            <ColourSwatches value={draft.colour} onChange={setColour} />
            <SectionLabel>{copy.customizeAnyColour}</SectionLabel>
            <ColourPicker value={colour} turn={turn} onDrag={dragColour} />
            <ActionButton label={copy.customizeReset} variant="outline" onPress={reset} disabled={own} />
          </View>
        </Section>

        <Section title={copy.customizeThemes}>
          <View style={styles.block}>
            <ThemeSwatches value={draft.colour ? null : draft.family} onChange={setFamily} />
          </View>
        </Section>

        <Section title={copy.settingsMode}>
          <View style={styles.block}>
            <SegmentedControl label={copy.settingsMode} hideLabel options={APPEARANCES} value={draft.appearance} onChange={(v) => set('appearance', v)} />
          </View>
        </Section>

        <Section title={copy.customizeMore}>
          <Row icon="palette" label={copy.customizeOrnament} last />
          <View style={styles.control}>
            <SegmentedControl label={copy.customizeOrnament} hideLabel options={trimOptions()} value={trim} onChange={(v) => set('trim', v)} />
          </View>
          <Row icon="glass" label={copy.settingsGlass} subtitle={copy.settingsGlassHint} last />
          <View style={styles.control}>
            <SegmentedControl label={copy.settingsGlass} hideLabel options={glassOptions()} value={draft.glass} onChange={(v) => set('glass', v)} />
          </View>
          <Row
            icon="sparkle"
            label={copy.settingsHaptics}
            subtitle={copy.settingsHapticsHint}
            trailing={
              <ThemedSwitch
                accessibilityLabel={copy.settingsHaptics}
                value={draft.haptics}
                onValueChange={(v) => set('haptics', v)}
              />
            }
          />
          <Row
            icon="journey"
            label={copy.settingsShowStats}
            subtitle={copy.settingsShowStatsHint}
            trailing={
              <ThemedSwitch
                accessibilityLabel={copy.settingsShowStats}
                value={draft.showStats}
                onValueChange={(v) => set('showStats', v)}
              />
            }
            last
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
          trailing={<ThemedSwitch accessibilityLabel={copy.customizeArabicNames} value={prefs.arabicNames} onValueChange={prefs.setArabicNames} />}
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
          trailing={<ThemedSwitch accessibilityLabel={copy.customizeKhatmahDetails} value={prefs.khatmahDetails} onValueChange={prefs.setKhatmahDetails} />}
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
          trailing={<ThemedSwitch accessibilityLabel={copy.customizeArabicTerms} value={prefs.arabicTerms} onValueChange={prefs.setArabicTerms} />}
        />
      </Section>
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderWidth: 1, borderRadius: 20, padding: 8 },
  dots: { flexDirection: 'row', gap: 6, borderWidth: 1, borderRadius: 14, padding: 8 },
  dot: { width: 18, height: 18, borderRadius: 9 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  block: { padding: 16, gap: 14 },
  stack: { gap: 16, paddingTop: 4 },
  section: { gap: 8 },
  sectionTitle: { marginHorizontal: 8 },
  note: { fontFamily: font.ui, fontSize: 13, marginHorizontal: 8 },
  control: { paddingHorizontal: 16, paddingBottom: 14 },
});
