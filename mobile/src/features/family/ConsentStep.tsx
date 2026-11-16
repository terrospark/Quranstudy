import { Pressable, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { useJariya } from '../../theme/theme';
import { sheet } from '../reader/sheetStyles';

interface Props {
  busy: boolean;
  message: string | null;
  /** Whether an email is out. Until then there is nothing to confirm, so only resend is offered. */
  sent: boolean;
  onCheck: () => void;
  onResend: () => void;
}

/** Parental consent by email: explain what is kept, then wait for the parent to confirm. */
export function ConsentStep({ busy, message, sent, onCheck, onResend }: Props) {
  const j = useJariya();
  return (
    <View style={{ gap: 16 }}>
      <Text style={[sheet.heading, { color: j.ink }]}>Parental consent</Text>
      <Text style={{ fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, color: j.soft }}>
        {'Before adding a child or teen profile, we need your consent as their parent or guardian (Nigeria Data Protection Act 2023).\n\nFor each child we keep only a nickname, an age band (under 13 or 13–17) and their learning progress. No real names, photos, location or contacts. No ads, no tracking, no chat, and nothing is ever sold. You can delete a profile or withdraw consent at any time.'}
      </Text>
      {sent && (
        <Text style={{ fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 22, color: j.ink }}>
          {"We've emailed you a link to confirm. Open it, then come back."}
        </Text>
      )}
      {message && (
        <Text accessibilityRole="alert" style={{ fontFamily: 'Inter-Regular', fontSize: 15, color: j.error }}>
          {message}
        </Text>
      )}
      {sent && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Check again"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCheck}
          style={[sheet.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
        >
          <Text style={[sheet.buttonText, { color: j.buttonInk }]}>Check again</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Send the email again"
        disabled={busy}
        onPress={onResend}
        style={[sheet.button, { borderWidth: 1, borderColor: j.outline }]}
      >
        <Text style={[sheet.buttonText, { color: j.ink }]}>Send the email again</Text>
      </Pressable>
    </View>
  );
}
