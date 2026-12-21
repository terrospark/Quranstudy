import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useIsChildDevice } from '../../state/childDevice';
import { useWelcome } from '../../state/welcome';
import { radius } from '../../theme/scale';
import { useJariya } from '../../theme/theme';
import { MAX_FONT_SCALE, type as typeTokens } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { AdhkarOfDayCard } from './AdhkarOfDayCard';
import { turnOnAdhkarOfDay, useAdhkarOfDay } from './adhkarOfDay';

type Phase = 'ask' | 'on' | 'blocked';

/** Whether to put the one-time question: to someone past the first-run reminders who has never been asked. */
export function useShouldAskAdhkarOfDay(): boolean {
  const welcomed = useWelcome((s) => s.done);
  const remindersAsked = useWelcome((s) => s.remindersAsked);
  const hydrated = useAdhkarOfDay((s) => s.hydrated);
  const asked = useAdhkarOfDay((s) => s.asked);
  const enabled = useAdhkarOfDay((s) => s.enabled);
  const child = useIsChildDevice();
  return welcomed && remindersAsked && hydrated && !asked && !enabled && !child;
}

/**
 * Asked once, over Today, of people who set Jariya up before the adhkar of the day existed (new
 * people are asked on the first-run reminders instead). "Turn on" asks the phone for notifications;
 * either answer, or closing it, means it is never asked again. Settings can change it any time.
 */
export function AdhkarOfDayAsk() {
  const j = useJariya();
  const insets = useSafeAreaInsets();
  const should = useShouldAskAdhkarOfDay();
  const [phase, setPhase] = useState<Phase>('ask');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);

  // Stays up after the answer is saved, to show how it went.
  if (!open || (!should && phase === 'ask')) return null;

  const close = () => {
    useAdhkarOfDay.getState().setAsked(true);
    setOpen(false);
  };

  const turnOn = async () => {
    setBusy(true);
    try {
      const allowed = await turnOnAdhkarOfDay();
      setPhase(allowed ? 'on' : 'blocked');
      if (allowed) void haptics.success();
    } finally {
      setBusy(false);
    }
  };

  const notNow = () => {
    void haptics.tick();
    close();
  };

  const button = (label: string, kind: 'primary' | 'text', onPress: () => void, id: string) => (
    <Pressable
      testID={id}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, kind === 'primary' && { backgroundColor: j.buttonFill }, { opacity: busy ? 0.6 : pressed ? 0.8 : 1 }]}
    >
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: kind === 'primary' ? j.buttonInk : j.soft }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={[styles.scrim, { paddingBottom: insets.bottom + 12, paddingTop: insets.top + 12 }]}>
        <View testID="adhkar-of-day-ask" accessibilityViewIsModal style={[styles.card, { backgroundColor: j.bg, borderColor: j.cardBorder }]}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: j.ink }]}>{copy.adhkarOfDay.askTitle}</Text>
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.lead, { color: j.soft }]}>
              {phase === 'on' ? copy.adhkarOfDay.askOnNote : phase === 'blocked' ? copy.adhkarOfDay.blocked : copy.adhkarOfDay.askLead}
            </Text>
            <AdhkarOfDayCard on={phase === 'on'} onChange={() => undefined} showSwitch={false} />
            {phase === 'ask' ? (
              <>
                {button(copy.adhkarOfDay.askOn, 'primary', () => void turnOn(), 'adhkar-of-day-ask-on')}
                {button(copy.adhkarOfDay.askNotNow, 'text', notNow, 'adhkar-of-day-ask-skip')}
              </>
            ) : (
              button(copy.adhkarOfDay.askDone, 'primary', close, 'adhkar-of-day-ask-done')
            )}
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.note, { color: j.muted }]}>{copy.adhkarOfDay.askLater}</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // No scrim token exists; ActionMenu draws the same dim.
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end', paddingHorizontal: 12 },
  card: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth, padding: 20, maxWidth: 520, width: '100%', alignSelf: 'center', flexShrink: 1 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 12 },
  title: { fontFamily: typeTokens.display, fontSize: 22, lineHeight: 28 },
  lead: { fontFamily: typeTokens.ui, fontSize: 15, lineHeight: 21 },
  note: { fontFamily: typeTokens.ui, fontSize: 13, lineHeight: 18, textAlign: 'center' },
  button: { minHeight: 50, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontFamily: typeTokens.uiSemiBold, fontSize: 16 },
});
