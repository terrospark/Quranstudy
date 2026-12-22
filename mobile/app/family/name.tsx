import { familyText } from '../../src/features/family/familyText';
import { AccessibleTextInput as TextInput } from '../../src/ui/AccessibleTextInput';
import { useUpdateLearner } from '../../src/api/family';
import type { Learner } from '../../src/api/types';
import { ProfileSheet, SheetError } from '../../src/features/family/ProfileSheet';
import { useAutoSave } from '../../src/features/family/useAutoSave';
import { useJariya } from '../../src/theme/theme';

const valid = (n: string) => n.trim().length >= 1 && n.trim().length <= 30;

function NameForm({ learner }: { learner: Learner }) {
  const j = useJariya();
  const update = useUpdateLearner(learner.id);
  const name = useAutoSave(
    learner.displayName,
    (nickname) => update.mutateAsync({ nickname: nickname.trim() }),
    familyText('saveFailed'),
    { keyOf: (n) => n.trim(), validate: valid },
  );
  // Saved when editing ends (return key, or the field losing focus), not per keystroke.
  const done = () => {
    if (!valid(name.value)) name.reject(familyText('nicknameError'));
    else name.commit(name.value.trim());
  };
  return (
    <>
      <TextInput
        accessibilityLabel={familyText('nickname')}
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
  return <ProfileSheet title={familyText('name')}>{(l) => <NameForm learner={l} />}</ProfileSheet>;
}
