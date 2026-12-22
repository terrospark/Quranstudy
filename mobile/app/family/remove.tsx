import { familyText } from '../../src/features/family/familyText';
import { errorText } from '../../src/api/errorText';
import { router } from '../../src/navigation/router';
import { useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../src/ui/AccessibleText';
import { useRemoveLearner } from '../../src/api/family';
import { useActiveLearnerId, useMe } from '../../src/api/queries';
import type { Learner } from '../../src/api/types';
import { usePlayer } from '../../src/audio/player';
import { copy } from '../../src/copy';
import { ProfileSheet, SheetError } from '../../src/features/family/ProfileSheet';
import { sheet } from '../../src/features/reader/sheetStyles';
import { haptics } from '../../src/haptics';
import { useLearner } from '../../src/state/learner';
import { useJariya } from '../../src/theme/theme';
import { destructiveButton } from '../../src/ui/destructive';

/** The same nickname, whatever the capitals and whichever way the keyboard composed its letters. */
const sameName = (typed: string, name: string) =>
  typed.trim().normalize('NFC').toLowerCase() === name.trim().normalize('NFC').toLowerCase();

/** Typing the nickname (trimmed, ignoring capitals and letter composition) enables the button. */
function RemoveForm({ learner }: { learner: Learner }) {
  const j = useJariya();
  const me = useMe();
  const activeId = useActiveLearnerId();
  const setLearner = useLearner((s) => s.setLearner);
  const remove = useRemoveLearner(learner.id);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const name = learner.displayName;

  if (learner.kind === 'self') {
    return <Text style={[sheet.rowText, { color: j.soft }]}>{familyText('removeOwn')}</Text>;
  }

  const ready = sameName(typed, name) && !busy;
  const removeStyle = destructiveButton(j, ready);

  const onRemove = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      await remove.mutateAsync();
      if (learner.id === activeId) {
        const adult = me.data?.learners.find((l) => l.kind === 'self' && l.id !== learner.id);
        // Playback must not cross profiles.
        usePlayer.getState().stop();
        setLearner(adult?.id ?? null);
      }
      void haptics.select();
      // Closes this sheet and the profile under it, back to wherever the profile was
      // opened from (Family, Today or Practice); busy stays set while they go.
      router.dismiss(2);
    } catch (e) {
      setError(errorText(e, familyText('removeFailed')));
      setBusy(false);
      void haptics.warn();
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <>
      <Text style={[sheet.rowText, { color: j.soft }]}>
        {copy.removeWarning(name)}
      </Text>
      <TextInput
        accessibilityLabel={familyText('removeTypeName')}
        placeholder={name}
        placeholderTextColor={j.muted}
        autoCapitalize="none"
        autoCorrect={false}
        value={typed}
        onChangeText={setTyped}
        style={{
          minHeight: 48,
          borderWidth: 1,
          borderRadius: 14,
          paddingHorizontal: 14,
          fontFamily: 'Inter-Regular',
          fontSize: 16,
          color: j.ink,
          borderColor: j.outline,
          backgroundColor: j.surface,
        }}
      />
      <SheetError message={error} />
      {/* Disabled is outlined with muted text, never faded. */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={familyText('removeName', { name })}
        accessibilityState={{ disabled: !ready }}
        disabled={!ready}
        onPress={() => void onRemove()}
        style={[sheet.button, removeStyle.button]}
      >
        <Text style={[sheet.buttonText, { color: removeStyle.ink }]}>{familyText('removeName', { name })}</Text>
      </Pressable>
    </>
  );
}

export default function RemoveSheet() {
  return (
    <ProfileSheet title={familyText('removeProfile')} note={false}>
      {(l) => <RemoveForm learner={l} />}
    </ProfileSheet>
  );
}
