import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useQuranLessons } from '../../api/quranLessons';
import { copy } from '../../copy';
import { haptics } from '../../haptics';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { OrnamentDivider } from '../../ui/OrnamentDivider';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { LockedPreview } from './GuestCards';
import { GuestTasteCard } from '../teacher/GuestTasteCard';
import { learnPath } from '../lessons/learnPath';
import { lessonRoute } from '../lessons/LearnPathList';
import { inMvp } from '../mvp';

/**
 * Practice for guests: try the first lesson (and the Playground, when it is in the MVP) freely, then
 * create an account to keep progress. The lesson's title and length come from the course itself.
 */
export function GuestPractice({ title }: { title: string }) {
  const j = useJariya();
  const inset = useTabContentInset();
  const course = useQuranLessons().data;
  const first = course ? (learnPath(course, new Set()).stages[0]?.lessons[0] ?? null) : null;
  return (
    <LargeTitle title={title} right={<ProfileButton />} bottomInset={inset}>
      <View style={styles.stack}>
        <GuestTasteCard />
        <Card style={[styles.tryCard, { borderColor: j.goldBadge, borderWidth: 1 }]}>
          <Text style={[styles.eyebrow, { color: j.goldText }]}>{copy.guestTryEyebrow}</Text>
          <Text style={[styles.tryTitle, { color: j.ink }]}>{copy.guestTryTitle}</Text>
          <Text style={[styles.tryBody, { color: j.soft }]}>
            {inMvp('playground')
              ? copy.guestTryBodyPlayground
              : copy.guestTryBody}
          </Text>
          <View style={styles.tryButtons}>
            {first ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.guestTryLesson(first.title)}
                onPress={() => {
                  void haptics.select();
                  router.push(lessonRoute(first.id) as never);
                }}
                style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
              >
                <Text style={[styles.primaryBtnText, { color: j.buttonInk }]}>{copy.guestTryLesson(first.title)}</Text>
              </Pressable>
            ) : null}
            {first?.minutes ? (
              <Text style={[styles.minutes, { color: j.soft }]}>{copy.lessonMinutes(first.minutes)}</Text>
            ) : null}
            {inMvp('playground') ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.guestOpenPlayground}
                onPress={() => router.push('/practice/playground')}
                style={[styles.secondaryBtn, { borderColor: j.outline, backgroundColor: j.surface }]}
              >
                <Text style={[styles.secondaryBtnText, { color: j.ink }]}>{copy.guestOpenPlayground}</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
        <View style={styles.dividerWrap}>
          <OrnamentDivider />
        </View>
        <LockedPreview rows={[copy.guestPreviewLessons, copy.guestPreviewReview, copy.guestPreviewGrammar, copy.guestPreviewHifz]} />
      </View>
    </LargeTitle>
  );
}

/** Progress for guests. */
export function GuestProgress() {
  const inset = useTabContentInset();
  return (
    <LargeTitle title={copy.journey} right={<ProfileButton />} bottomInset={inset}>
      <LockedPreview rows={[copy.guestPreviewStreak, copy.statAyat, copy.statThisWeek, copy.journeyHifz]} />
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  tryCard: { marginHorizontal: 20, padding: 18, gap: 8 },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 13, letterSpacing: 0.2 },
  minutes: { fontFamily: font.ui, fontSize: 14, textAlign: 'center' },
  tryTitle: { fontFamily: font.display, fontSize: 22 },
  tryBody: { fontFamily: font.reading, fontSize: 16, lineHeight: 22 },
  tryButtons: { gap: 8, marginTop: 4 },
  primaryBtn: { minHeight: 48, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontFamily: font.uiSemiBold, fontSize: 15, textAlign: 'center' },
  secondaryBtn: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  dividerWrap: { paddingHorizontal: 20 },
});
