import { router } from 'expo-router';
import { BlurView } from 'expo-blur';
import { Pressable, StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { haptics } from '../../haptics';
import { useIsGuest } from '../../state/auth';
import { useJariya } from '../../theme/theme';
import { Card } from '../../ui/primitives/Card';
import { dueNudge, useGuestNudges, type NudgeKind } from './guestNudges';

export const GUEST_PREVIEW_LINE = 'Track your reading, streaks and memorisation.';
export const GUEST_CTA = 'Create a free account';

const NUDGE_COPY: Record<NudgeKind, { title: string; body: string }> = {
  bookmark: {
    title: 'Keep your bookmarks safe',
    body: 'A free account keeps your place and bookmarks if you change phones.',
  },
  days: {
    title: 'Enjoying your reading?',
    body: 'A free account tracks your streak and progress. Everything you have saved so far comes with you.',
  },
};

export const openSignUp = () => {
  void haptics.select();
  router.push('/sign-in');
};

/** The one-time, dismissible invitation shown to guests on Today, never while reading. */
export function GuestNudgeCard() {
  const j = useJariya();
  const guest = useIsGuest();
  const kind = useGuestNudges(dueNudge);
  const dismiss = useGuestNudges((s) => s.dismiss);
  if (!guest || !kind) return null;
  const { title, body } = NUDGE_COPY[kind];
  return (
    <Card testID="guest-nudge" style={styles.nudge}>
      <Text style={[styles.title, { color: j.ink }]}>{title}</Text>
      <Text style={[styles.body, { color: j.soft }]}>{body}</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={GUEST_CTA}
          onPress={() => {
            dismiss(kind);
            openSignUp();
          }}
          style={[styles.primary, { backgroundColor: j.buttonFill }]}
        >
          <Text style={[styles.primaryText, { color: j.buttonInk }]}>{GUEST_CTA}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Not now" onPress={() => dismiss(kind)} style={styles.secondary}>
          <Text style={[styles.secondaryText, { color: j.soft }]}>Not now</Text>
        </Pressable>
      </View>
    </Card>
  );
}

/** A quiet invitation to sign in or create an account (Settings, Today). */
export function GuestAccountCard() {
  const j = useJariya();
  return (
    <Card testID="guest-account" style={styles.nudge}>
      <Text style={[styles.title, { color: j.ink }]}>You are using Jariya as a guest</Text>
      <Text style={[styles.body, { color: j.soft }]}>{GUEST_PREVIEW_LINE} Everything you have saved so far comes with you.</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={GUEST_CTA} onPress={openSignUp} style={[styles.primary, { backgroundColor: j.buttonFill }]}>
          <Text style={[styles.primaryText, { color: j.buttonInk }]}>{GUEST_CTA}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Sign in" onPress={openSignUp} style={styles.secondary}>
          <Text style={[styles.secondaryText, { color: j.accent }]}>Sign in</Text>
        </Pressable>
      </View>
    </Card>
  );
}

/** Practice and Progress for guests: the real shape of the screen, blurred, with one clear way in. */
export function LockedPreview({ rows }: { rows: readonly string[] }) {
  const j = useJariya();
  return (
    <View testID="locked-preview" style={styles.preview}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.ghosts}>
        {rows.map((label) => (
          <Card key={label} style={styles.ghost}>
            <Text style={[styles.title, { color: j.ink }]}>{label}</Text>
            <View style={[styles.bar, { backgroundColor: j.ringTrack }]} />
            <View style={[styles.bar, styles.barShort, { backgroundColor: j.ringTrack }]} />
          </Card>
        ))}
      </View>
      <BlurView intensity={40} tint={j.dark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} />
      <View style={styles.centre}>
        <Card style={styles.nudge}>
          <Text accessibilityRole="header" style={[styles.title, { color: j.ink }]}>
            {GUEST_PREVIEW_LINE}
          </Text>
          <Text style={[styles.body, { color: j.soft }]}>It is free, and everything you have saved so far comes with you.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={GUEST_CTA} onPress={openSignUp} style={[styles.primary, { backgroundColor: j.buttonFill }]}>
            <Text style={[styles.primaryText, { color: j.buttonInk }]}>{GUEST_CTA}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Sign in" onPress={openSignUp} style={styles.secondary}>
            <Text style={[styles.secondaryText, { color: j.accent }]}>I already have an account</Text>
          </Pressable>
        </Card>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nudge: { marginHorizontal: 20, padding: 18, gap: 8 },
  title: { fontFamily: 'Inter-SemiBold', fontSize: 16, lineHeight: 22 },
  body: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' },
  primary: { minHeight: 44, borderRadius: 22, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  primaryText: { fontFamily: 'Inter-SemiBold', fontSize: 15 },
  secondary: { minHeight: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { fontFamily: 'Inter-SemiBold', fontSize: 14 },
  preview: { flex: 1, minHeight: 420, overflow: 'hidden', borderRadius: 16 },
  ghosts: { gap: 14, paddingHorizontal: 20 },
  ghost: { padding: 18, gap: 10 },
  bar: { height: 10, borderRadius: 5, width: '100%' },
  barShort: { width: '55%' },
  centre: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
});
