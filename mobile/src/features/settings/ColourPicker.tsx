import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { copy } from '../../copy';
import { asColour } from '../../theme/settings';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../theme/type';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { type HsbColour, hexToHsb, hsbToHex } from '../prayer/colours';
import { ColourStrip } from './ColourStrip';
import { hueName } from './namedColours';

const RAINBOW = [0, 60, 120, 180, 240, 300, 360].map((h) => hsbToHex({ h, s: 1, b: 1 }));
const hexOf = (c: HsbColour) => hsbToHex(c).toUpperCase();
const percent = (v: number) => `${Math.round(v * 100)}%`;

/**
 * Any colour at all: strips for hue, vividness and brightness, or its code typed in. Android and web
 * only; an iPhone uses the system's own picker. It keeps hue, vividness and brightness itself, because
 * a grey or black hex has no hue to remember.
 *
 * `turn` changes when the colour is set some other way, such as Undo; the picker then starts afresh.
 */
export function ColourPicker({ value, turn, onDrag }: { value: string; turn: number; onDrag: (hex: string, shown: () => void) => void }) {
  const j = useJariya();
  const [hsb, setHsb] = useState(() => hexToHsb(value));
  const [seen, setSeen] = useState(turn);
  const [typed, setTyped] = useState<string | null>(null);
  if (turn !== seen) {
    setSeen(turn);
    setHsb(hexToHsb(value));
    setTyped(null);
  }
  /** The newest colour, ahead of the one shown while a finger is moving. */
  const newest = useRef(hsb);
  useEffect(() => {
    newest.current = hsb;
  }, [hsb, turn]);

  const move = useCallback(
    (part: Partial<HsbColour>) => {
      const next = { ...newest.current, ...part };
      newest.current = next;
      onDrag(hexOf(next), () => {
        setHsb(next);
        setTyped(null);
      });
    },
    [onDrag],
  );
  const setH = useCallback((v: number) => move({ h: v * 360 }), [move]);
  const setS = useCallback((v: number) => move({ s: v }), [move]);
  const setB = useCallback((v: number) => move({ b: v }), [move]);

  const type = (input: string) => {
    const code = input.replace(/[^0-9a-fA-F]/g, '').slice(0, 6).toUpperCase();
    setTyped(code);
    const hex = asColour(`#${code}`);
    if (hex) onDrag(hex, () => setHsb(hexToHsb(hex)));
  };
  const code = typed ?? value.slice(1);
  const unfinished = typed !== null && typed.length < 6;

  return (
    <View style={styles.stack}>
      <ColourStrip testID="colour-hue" label={copy.prayerColourHue} value={hsb.h / 360} step={1 / 36} stops={RAINBOW} fill={hexOf({ h: hsb.h, s: 1, b: 1 })} spoken={`${hueName(hsb.h)}, ${Math.round(hsb.h)}°`} onChange={setH} />
      <ColourStrip testID="colour-saturation" label={copy.prayerColourSaturation} value={hsb.s} step={0.05} stops={[hexOf({ ...hsb, s: 0 }), hexOf({ ...hsb, s: 1 })]} fill={hexOf(hsb)} spoken={percent(hsb.s)} onChange={setS} />
      <ColourStrip testID="colour-brightness" label={copy.prayerColourBrightness} value={hsb.b} step={0.05} stops={['#000000', hexOf({ ...hsb, b: 1 })]} fill={hexOf(hsb)} spoken={percent(hsb.b)} onChange={setB} />
      <View style={styles.codeRow}>
        <Text accessible={false} maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.codeLabel, { color: j.soft }]}>
          {copy.customizeCode}
        </Text>
        <TextInput
          testID="colour-code"
          accessibilityLabel={copy.customizeCode}
          value={`#${code}`}
          onChangeText={type}
          onBlur={() => setTyped(null)}
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          maxFontSizeMultiplier={MAX_FONT_SCALE}
          style={[styles.code, { color: j.ink, borderColor: j.outline, backgroundColor: j.bg }]}
        />
      </View>
      {unfinished ? (
        <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.hint, { color: j.soft }]}>
          {copy.customizeCodeHint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 10 },
  codeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  codeLabel: { fontFamily: font.ui, fontSize: 13 },
  code: { minWidth: 124, minHeight: 48, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, fontFamily: font.uiSemiBold, fontSize: 16, writingDirection: 'ltr', textAlign: 'left' },
  hint: { fontFamily: font.ui, fontSize: 13 },
});
