import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GOAL_LABELS, LEVEL_LABELS, useCreateProfile, type Goal, type Level } from '../../api/family';
import { haptics } from '../../haptics';
import { useWelcome, type ArabicLevel } from '../../state/welcome';
import { useJariya } from '../../theme/theme';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { sheet } from '../reader/sheetStyles';
import { Chips } from './AddChildForm';

/** The first-open answer ("how well do you read Arabic?") seeds the reading level. */
const LEVEL_FROM_WELCOME: Record<ArabicLevel, Level> = {
  beginner: 'learning_letters',
  some: 'reads_slowly',
  fluent: 'reads_fluently',
};

/**
 * Shown once, after the first sign-in, when the server has no Account or Learner yet. Creates the
 * Account and the adult's own Learner; a parent setting up only for a child goes on to add them.
 */
export function CreateProfileForm() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const audience = useWelcome((s) => s.audience);
  const welcomeLevel = useWelcome((s) => s.level);
  const create = useCreateProfile();
  const parentOnly = audience === 'child';

  const [name, setName] = useState('');
  const [level, setLevel] = useState<Level>(welcomeLevel ? LEVEL_FROM_WELCOME[welcomeLevel] : 'cannot_read');
  const [goal, setGoal] = useState<Goal>('daily_reading');
  const [adult, setAdult] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const onSave = async () => {
    if (inFlight.current) return;
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 30) {
      setError('Please enter your name (1–30 characters)');
      return;
    }
    if (!adult) {
      setError('Please confirm you are 18 or older. Younger learners join through a parent.');
      return;
    }
    setError(null);
    inFlight.current = true;
    try {
      await create.mutateAsync({ role: parentOnly ? 'parent' : 'learner', name: trimmed, level, goal });
      void haptics.complete();
      router.replace('/today');
      if (parentOnly) router.push('/family/add');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create your profile. Please try again.');
    } finally {
      inFlight.current = false;
    }
  };

  const busy = create.isPending;
  return (
    <ScrollView
      testID="create-profile"
      style={{ flex: 1, backgroundColor: j.bg }}
      contentContainerStyle={[sheet.body, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={[sheet.heading, { color: j.ink }]}>Set up your profile</Text>
      <Text style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.soft }}>
        {parentOnly
          ? 'First your account, then your child’s profile. Progress stays private to your family.'
          : 'This is how Jariya keeps your reading, memorisation and streak. Only you can see it.'}
      </Text>

      <View style={{ gap: 8 }}>
        <Text style={[sheet.label, { color: j.muted }]}>Your name</Text>
        <TextInput
          accessibilityLabel="Your name"
          placeholder="Name or kunya"
          placeholderTextColor={j.muted}
          maxLength={30}
          autoCapitalize="words"
          value={name}
          onChangeText={setName}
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
      </View>

      {parentOnly ? null : (
        <>
          <Chips label="Reading level" labels={LEVEL_LABELS} value={level} onChange={setLevel} />
          <Chips label="Main goal" labels={GOAL_LABELS} value={goal} onChange={setGoal} />
        </>
      )}

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: adult }}
        testID="create-profile-adult"
        onPress={() => {
          void haptics.select();
          setAdult((a) => !a);
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}
      >
        <View
          style={{
            width: 24,
            height: 24,
            borderRadius: 7,
            borderWidth: 1.5,
            borderColor: adult ? j.buttonFill : j.outline,
            backgroundColor: adult ? j.buttonFill : 'transparent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {adult ? <Text style={{ color: j.buttonInk, fontFamily: 'Inter-SemiBold', fontSize: 15 }}>✓</Text> : null}
        </View>
        <Text style={{ flex: 1, fontFamily: 'Inter-Regular', fontSize: 15, color: j.ink }}>I am 18 or older</Text>
      </Pressable>

      {error ? (
        <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
          {error}
        </Text>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Create profile"
        testID="create-profile-save"
        accessibilityState={{ disabled: busy }}
        disabled={busy}
        onPress={() => void onSave()}
        style={[sheet.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
      >
        <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{busy ? 'Saving…' : 'Create profile'}</Text>
      </Pressable>
    </ScrollView>
  );
}
