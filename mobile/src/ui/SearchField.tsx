import { Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../theme/theme';
import { MAX_FONT_SCALE } from '../theme/type';
import { AccessibleTextInput as TextInput } from './AccessibleTextInput';
import { Icon } from './icons';

type Props = {
  value: string;
  onChange: (next: string) => void;
  /** Shown while empty, and read aloud. */
  label: string;
  clearLabel: string;
  onSubmit?: (text: string) => void;
  testID?: string;
};

/** A search box in the page: a magnifier, the text, and a cross to clear it. */
export function SearchField({ value, onChange, label, clearLabel, onSubmit, testID }: Props) {
  const j = useJariya();
  return (
    <View style={[styles.box, { backgroundColor: j.card, borderColor: j.cardBorder }]}>
      <Icon name="search" color={j.soft} size={20} />
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        placeholder={label}
        placeholderTextColor={j.soft}
        value={value}
        onChangeText={onChange}
        onSubmitEditing={onSubmit && ((e) => onSubmit(e.nativeEvent.text))}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        clearButtonMode="never"
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={[styles.input, { color: j.ink }]}
      />
      {value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={clearLabel} hitSlop={8} onPress={() => onChange('')} style={styles.clear}>
          <Icon name="close" color={j.soft} size={18} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1 },
  input: { flex: 1, minWidth: 0, minHeight: 44, fontFamily: 'Inter-Regular', fontSize: 15 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginEnd: -12 },
});
