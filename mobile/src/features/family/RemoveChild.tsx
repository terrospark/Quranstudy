import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useJariya } from '../../theme/theme';

interface Props {
  name: string;
  busy?: boolean;
  error?: string | null;
  onRemove: () => void;
}

/** Typing the exact nickname unlocks the button. */
export function RemoveChild({ name, busy, error, onRemove }: Props) {
  const j = useJariya();
  const [typed, setTyped] = useState('');
  const ready = typed.trim() === name && !busy;
  return (
    <View style={{ gap: 10 }}>
      <Text style={[styles.heading, { color: j.ink }]}>Remove this profile</Text>
      <Text style={[styles.note, { color: j.soft }]}>
        {`This deletes ${name} and all of their progress. Type ${name} to confirm.`}
      </Text>
      <TextInput
        accessibilityLabel="Type the nickname to confirm"
        placeholder={name}
        placeholderTextColor={j.muted}
        autoCapitalize="none"
        autoCorrect={false}
        value={typed}
        onChangeText={setTyped}
        style={[styles.input, { color: j.ink, borderColor: j.outline, backgroundColor: j.surface }]}
      />
      {error && (
        <Text accessibilityRole="alert" style={[styles.note, { color: j.error }]}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${name}`}
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={onRemove}
        style={[styles.button, { borderColor: j.error, opacity: ready ? 1 : 0.4 }]}
      >
        <Text style={[styles.buttonText, { color: j.error }]}>{`Remove ${name}`}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  note: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontFamily: 'Inter-Regular',
    fontSize: 16,
  },
  button: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16, textAlign: 'center' },
});
