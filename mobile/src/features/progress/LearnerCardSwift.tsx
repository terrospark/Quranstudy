import { router } from 'expo-router';
import { HStack, Image, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui';
import { background, clipShape, foregroundStyle, frame, padding } from '@expo/ui/swift-ui/modifiers';
import type { LearnerProfile } from '../../api/types';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { SwiftGlassCard, swiftFont } from '../../ui/swift';
import { formatGregorian, formatHijri, hijriMonthLabel } from './hijri';

export const labelOf = (v: string | null) =>
  v ? v.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '—';

const initialOf = (name: string) => (name.trim()[0] ?? 'L').toUpperCase();

/** A small capsule: icon and text on a faint wash. */
function Chip({ icon, text, color, wash }: { icon: 'moon.stars.fill' | 'flame.fill' | 'book.fill'; text: string; color: string; wash: string }) {
  return (
    <HStack spacing={5} alignment="center" modifiers={[padding({ horizontal: 10, vertical: 5 }), background(wash), clipShape('capsule')]}>
      <Image systemName={icon} size={11} color={color} />
      <Text modifiers={[swiftFont('uiSemiBold', 12), foregroundStyle(color)]}>{text}</Text>
    </HStack>
  );
}

/**
 * The Learner card: who is studying, since when (Gregorian and Hijri), this Hijri month and the
 * streak. Tapping it opens the learner's page to change the name, level or goal (not on a child
 * device, where the learner cannot edit themselves).
 */
export function LearnerCardSwift({ profile, today = new Date() }: { profile: LearnerProfile; today?: Date }) {
  const j = useJariya();
  const { identity } = profile;
  const created = identity.createdAt ? new Date(identity.createdAt) : null;
  const since = created && !Number.isNaN(created.getTime()) ? copy.learnerSince(formatGregorian(created), formatHijri(created)) : null;
  const streak = profile.streak?.current ?? 0;
  const edit = identity.childMode
    ? undefined
    : () => {
        void haptics.select();
        router.push(`/family/${identity.id}`);
      };

  return (
    <SwiftGlassCard testID="journey-identity" onPress={edit} label={`${identity.displayName}. ${copy.learnerEdit}`}>
      <VStack alignment="leading" spacing={14}>
        <HStack spacing={14} alignment="center">
          {/* Initial on a gold seal: a geometric medallion, not a portrait. */}
          <ZStack modifiers={[frame({ width: 58, height: 58 })]}>
            <Image systemName="seal.fill" size={58} color={j.gold} />
            <Image systemName="seal" size={58} color={j.goldText} />
            <Text modifiers={[swiftFont('display', 24), foregroundStyle(j.card)]}>{initialOf(identity.displayName)}</Text>
          </ZStack>
          <VStack alignment="leading" spacing={3}>
            <Text modifiers={[swiftFont('display', 22), foregroundStyle(j.ink)]}>{identity.displayName}</Text>
            <Text modifiers={[swiftFont('uiMedium', 13), foregroundStyle(j.soft)]}>
              {`${labelOf(identity.level)} · ${labelOf(identity.goal)}`}
            </Text>
          </VStack>
          <Spacer />
          {edit ? <Image systemName="chevron.right" size={13} color={j.muted} /> : null}
        </HStack>
        {since ? <Text modifiers={[swiftFont('ui', 12), foregroundStyle(j.muted)]}>{since}</Text> : null}
        <HStack spacing={8} alignment="center">
          <Chip icon="moon.stars.fill" text={hijriMonthLabel(today)} color={j.goldText} wash={j.goldFaint} />
          {streak > 0 ? <Chip icon="flame.fill" text={copy.streakDays(streak)} color={j.flameText} wash={j.goldFaint} /> : null}
        </HStack>
      </VStack>
    </SwiftGlassCard>
  );
}
