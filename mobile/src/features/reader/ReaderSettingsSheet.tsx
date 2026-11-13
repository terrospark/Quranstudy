import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { SCRIPTS } from './script';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';

export function ReaderSettingsSheet() {
  const j = useJariya();
  const { fontScale, script, showTranslation, setFontScale, setScript, setShowTranslation } = useReaderSettings();

  const stepButton = (label: string, glyph: string, next: number, disabled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => setFontScale(next)}
      style={{ width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: j.outline, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : 1 }}
    >
      <Text maxFontSizeMultiplier={1.3} style={[sheet.buttonText, { color: j.ink }]}>{glyph}</Text>
    </Pressable>
  );

  return (
    <ScrollView contentContainerStyle={sheet.body}>
      <Text style={[sheet.label, { color: j.muted }]}>Text size</Text>
      <View style={sheet.row}>
        {stepButton('Smaller text', 'A−', fontScale - FONT_SCALE_STEP, fontScale <= FONT_SCALE_MIN)}
        <Text style={[sheet.rowText, { color: j.ink, textAlign: 'center' }]}>{`${Math.round(fontScale * 100)}%`}</Text>
        {stepButton('Larger text', 'A+', fontScale + FONT_SCALE_STEP, fontScale >= FONT_SCALE_MAX)}
      </View>
      <Text style={[sheet.label, { color: j.muted }]}>Script</Text>
      <SegmentedControl label="Script" hideLabel options={SCRIPTS} value={script} onChange={setScript} />
      <View style={sheet.row}>
        <Text style={[sheet.rowText, { color: j.ink }]}>Show translation</Text>
        <Switch
          accessibilityLabel="Show translation"
          value={showTranslation}
          onValueChange={setShowTranslation}
          trackColor={{ true: j.accent, false: j.ringTrack }}
        />
      </View>
    </ScrollView>
  );
}
