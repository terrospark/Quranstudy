import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useReciters } from '../../api/queries';
import { usePlayer } from '../../audio/player';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { ErrorCard } from '../../ui/ErrorCard';
import { ShimmerList } from '../../ui/Shimmer';
import { Icon } from '../../ui/icons';
import { FONT_SCALE_MAX, FONT_SCALE_MIN, FONT_SCALE_STEP, useReaderSettings } from './readerSettings';
import { sheet } from './sheetStyles';

export function ReaderSettingsSheet() {
  const j = useJariya();
  const { fontScale, showTranslation, reciterId, setFontScale, setShowTranslation, setReciter } = useReaderSettings();
  const reciters = useReciters();

  const chooseReciter = (id: number) => {
    if (id === reciterId) return;
    void haptics.select();
    // The loaded ayahs belong to the old reciter; play starts afresh with the new one.
    const player = usePlayer.getState();
    if (player.playing || player.verseKey !== null) player.stop();
    setReciter(id);
  };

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
      <View style={sheet.row}>
        <Text style={[sheet.rowText, { color: j.ink }]}>Show translation</Text>
        <Switch
          accessibilityLabel="Show translation"
          value={showTranslation}
          onValueChange={setShowTranslation}
          trackColor={{ true: j.accent, false: j.ringTrack }}
        />
      </View>
      <Text style={[sheet.label, { color: j.muted }]}>Reciter</Text>
      {reciters.error ? (
        <ErrorCard error={reciters.error} onRetry={() => void reciters.refetch()} />
      ) : reciters.isLoading || !reciters.data ? (
        <ShimmerList rows={4} rowHeight={44} />
      ) : (
        <View accessibilityRole="radiogroup">
          {reciters.data.map((r) => {
            const selected = r.id === reciterId;
            return (
              <Pressable
                key={r.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => chooseReciter(r.id)}
                style={sheet.row}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[sheet.rowText, { color: j.ink }]}>{r.name}</Text>
                  {r.style && <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.muted }}>{r.style}</Text>}
                </View>
                {selected && <Icon name="check" color={j.accent} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </ScrollView>
  );
}
