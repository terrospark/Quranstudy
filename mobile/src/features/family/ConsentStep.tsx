import { familyText } from './familyText';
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
      <Text style={[sheet.heading, { color: j.ink }]}>{familyText('consentTitle')}</Text>
      <Text style={{ fontFamily: 'Inter-Regular', fontSize: 15, lineHeight: 22, color: j.soft }}>
        {`${familyText('consentWhy')}\n\n${familyText('consentKept')}`}
      </Text>
      {sent && (
        <Text style={{ fontFamily: 'Inter-Medium', fontSize: 16, lineHeight: 22, color: j.ink }}>
          {familyText('consentSent')}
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
          accessibilityLabel={familyText('checkAgain')}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCheck}
          style={[sheet.button, { backgroundColor: j.buttonFill, opacity: busy ? 0.6 : 1 }]}
        >
          <Text style={[sheet.buttonText, { color: j.buttonInk }]}>{familyText('checkAgain')}</Text>
        </Pressable>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={familyText('sendAgain')}
        disabled={busy}
        onPress={onResend}
        style={[sheet.button, { borderWidth: 1, borderColor: j.outline }]}
      >
        <Text style={[sheet.buttonText, { color: j.ink }]}>{familyText('sendAgain')}</Text>
      </Pressable>
    </View>
  );
}
