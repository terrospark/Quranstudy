import { TextInput } from 'react-native';
import { useUpdateLearner } from '../../src/api/family';
import type { Learner } from '../../src/api/types';
import { ProfileSheet, SheetError } from '../../src/features/family/ProfileSheet';
import { useAutoSave } from '../../src/features/family/useAutoSave';
import { useJariya } from '../../src/theme/theme';

const NAME_ERROR = 'Please enter a nickname (1–30 characters)';

function NameForm({ learner }: { learner: Learner }) {
  const j = useJariya();
  const update = useUpdateLearner(learner.id);
  const name = useAutoSave(
    learner.displayName,
    (nickname) => update.mutateAsync({ nickname }),
    'Could not save the change.',
    (n) => n.trim(),
  );
  // Saved when editing ends (return key, or the field losing focus), not per keystroke.
  const done = () => {
    const next = name.value.trim();
    if (next.length < 1 || next.length > 30) name.reject(NAME_ERROR);
    else name.commit(next);
  };
  return (
    <>
      <TextInput
        accessibilityLabel="Nickname"
        autoFocus
        maxLength={30}
        returnKeyType="done"
        value={name.value}
        onChangeText={name.edit}
        onEndEditing={done}
        placeholderTextColor={j.muted}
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
      <SheetError message={name.error} />
    </>
  );
}

/** The nickname; saved when you finish typing. */
export default function NameSheet() {
  return <ProfileSheet title="Name">{(l) => <NameForm learner={l} />}</ProfileSheet>;
}
