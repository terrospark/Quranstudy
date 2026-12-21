import { router } from '../../navigation/router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { AccessibleTextInput as TextInput } from '../../ui/AccessibleTextInput';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import {
  GOAL_LABELS,
  LEVEL_LABELS,
  useAddChild,
  useConsent,
  useRequestConsent,
  type Goal,
  type Level,
  type NewChild,
} from '../../api/family';
import { ApiError } from '../../api/client';
import { haptics } from '../../haptics';
import { withAlpha } from '../../theme/contrast';
import { useJariya } from '../../theme/theme';
import { SegmentedControl } from '../../ui/native/SegmentedControl';
import { sheet } from '../reader/sheetStyles';
import { ConsentStep } from './ConsentStep';
import { MAX_FONT_SCALE } from '../../theme/type';

type Age = NewChild['ageBand'];
const AGES = [
  { value: 'under_13', label: 'Under 13' },
  { value: '13_17', label: '13–17' },
] as const;

function Chips<T extends string>({
  label,
  labels,
  value,
  onChange,
}: {
  label: string;
  labels: Record<T, string>;
  value: T;
  onChange: (v: T) => void;
}) {
  const j = useJariya();
  return (
    <View style={{ gap: 8 }}>
      <Text style={[sheet.label, { color: j.muted }]}>{label}</Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(labels) as T[]).map((k) => {
          const selected = k === value;
          return (
            <Pressable
              key={k}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) void haptics.select();
                onChange(k);
              }}
              style={{
                minHeight: 44,
                paddingHorizontal: 16,
                borderRadius: 22,
                borderWidth: 1,
                borderColor: selected ? j.buttonFill : j.outline,
                backgroundColor: selected ? j.buttonFill : withAlpha(j.bg, 0),
                justifyContent: 'center',
              }}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={{ fontFamily: 'Inter-SemiBold', fontSize: 15, color: selected ? j.buttonInk : j.ink }}>
                {labels[k]}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The "Add a child" sheet: details first, then the email consent step when consent is not confirmed. */
export function AddChildForm() {
  const j = useJariya();
  const consent = useConsent();
  const requestConsent = useRequestConsent();
  const addChild = useAddChild();

  const [nickname, setNickname] = useState('');
  const [age, setAge] = useState<Age | null>(null);
  const [level, setLevel] = useState<Level>('cannot_read');
  const [goal, setGoal] = useState<Goal>('learn_to_read');
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'form' | 'consent'>('form');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  /** True once an email is known to be out: a successful send, or a request already pending. */
  const [sent, setSent] = useState(false);
  // State updates are async, so two taps in one frame would both pass a `busy` check.
  const inFlight = useRef(false);

  const draft = (): NewChild | null => {
    const name = nickname.trim();
    if (name.length < 1 || name.length > 30) {
      setError('Enter a nickname, 1 to 30 characters.');
      return null;
    }
    if (!age) {
      setError('Choose their age.');
      return null;
    }
    setError(null);
    return { nickname: name, ageBand: age, level, goal };
  };

  /** POSTs the child. Returns false when the server still wants consent (or failed, with a message set). */
  const create = async (child: NewChild): Promise<boolean> => {
    try {
      await addChild.mutateAsync(child);
      void haptics.complete();
      router.back();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'consent_required') return false;
      setError(e instanceof Error ? e.message : 'Could not add the child.');
      setStep('form');
      return true;
    }
  };

  const sendEmail = async () => {
    try {
      await requestConsent.mutateAsync();
      setMessage(null);
      setSent(true);
    } catch (e) {
      setSent(false);
      setMessage(e instanceof Error ? e.message : 'Could not send the email.');
    }
  };

  const onAdd = async () => {
    if (inFlight.current) return;
    const child = draft();
    if (!child) return;
    inFlight.current = true;
    setBusy(true);
    try {
      const read = await consent.refetch();
      const status = read.isError ? undefined : read.data;
      if (!status) {
        setError('We could not check consent. Check your internet and try again.');
        return;
      }
      if (status === 'confirmed' && (await create(child))) return;
      setStep('consent');
      // A pending request already has an email out; the parent can ask for another.
      if (status === 'pending') setSent(true);
      else await sendEmail();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  const onCheck = async () => {
    if (inFlight.current) return;
    const child = draft();
    if (!child) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const read = await consent.refetch();
      const status = read.isError ? undefined : read.data;
      if (!status) {
        setMessage('We could not check consent. Check your internet and try again.');
      } else if (status !== 'confirmed') {
        setMessage('Not confirmed yet. Open the link in the email we sent you.');
      } else if (!(await create(child))) {
        setMessage('Not confirmed yet. Open the link in the email we sent you.');
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={sheet.body} keyboardShouldPersistTaps="handled">
      {step === 'consent' ? (
        <ConsentStep
          busy={busy || requestConsent.isPending}
          message={message}
          sent={sent}
          onCheck={() => void onCheck()}
          onResend={() => {
            setBusy(true);
            void sendEmail().finally(() => setBusy(false));
          }}
        />
      ) : (
        <>
          <Text style={[sheet.heading, { color: j.ink }]}>Add a child</Text>
          <View style={{ gap: 8 }}>
            <Text style={[sheet.label, { color: j.muted }]}>Nickname</Text>
            <TextInput
              accessibilityLabel="Nickname"
              placeholder="Nickname"
              placeholderTextColor={j.muted}
              maxLength={30}
              value={nickname}
              onChangeText={setNickname}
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
            <Text style={{ fontFamily: 'Inter-Regular', fontSize: 13, color: j.soft }}>
              Use a nickname, not their full name.
            </Text>
          </View>
          <SegmentedControl label="Age" options={AGES} value={(age ?? '') as Age} onChange={setAge} />
          <Chips label="Reading level" labels={LEVEL_LABELS} value={level} onChange={setLevel} />
          <Chips label="Main goal" labels={GOAL_LABELS} value={goal} onChange={setGoal} />
          {error && (
            <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add child"
            accessibilityState={{ disabled: busy }}
            disabled={busy}
            onPress={() => void onAdd()}
            style={[sheet.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
          >
            <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{busy ? 'Saving…' : 'Add child'}</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}
