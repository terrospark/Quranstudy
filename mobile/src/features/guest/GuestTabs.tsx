import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useJariya } from '../../theme/theme';
import { type as font } from '../../theme/type';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { LargeTitle } from '../../ui/LargeTitle';
import { useTabContentInset } from '../../ui/NowPlaying';
import { OrnamentDivider } from '../../ui/OrnamentDivider';
import { ProfileButton } from '../../ui/ProfileButton';
import { Card } from '../../ui/primitives/Card';
import { LockedPreview } from './GuestCards';
import { inMvp } from '../mvp';

/** Practice for guests: try Lesson 1 (and the Playground, when it is in the MVP) freely, then create an account to save FSRS progress. */
export function GuestPractice({ title }: { title: string }) {
  const j = useJariya();
  const inset = useTabContentInset();
  return (
    <LargeTitle title={title} right={<ProfileButton />} bottomInset={inset}>
      <View style={styles.stack}>
        <Card style={[styles.tryCard, { borderColor: j.goldBadge, borderWidth: 1 }]}>
          <Text style={[styles.eyebrow, { color: j.goldText }]}>TRY FREE · NO ACCOUNT NEEDED</Text>
          <Text style={[styles.tryTitle, { color: j.ink }]}>Experience Quranic Arabic</Text>
          <Text style={[styles.tryBody, { color: j.soft }]}>
            {inMvp('playground')
              ? 'Try your first interactive lesson or explore grammar on any ayah before creating a free account.'
              : 'Try your first interactive lesson before creating a free account.'}
          </Text>
          <View style={styles.tryButtons}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Try Lesson 1: In the Name & Praise"
              onPress={() => router.push('/practice/lesson?id=stage1-lesson-1')}
              style={[styles.primaryBtn, { backgroundColor: j.buttonFill }]}
            >
              <Text style={[styles.primaryBtnText, { color: j.buttonInk }]}>
                Try Lesson 1: In the Name & Praise (4 min)
              </Text>
            </Pressable>
            {inMvp('playground') ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Open Ayah Grammar Playground"
                onPress={() => router.push('/practice/playground')}
                style={[styles.secondaryBtn, { borderColor: j.outline, backgroundColor: j.surface }]}
              >
                <Text style={[styles.secondaryBtnText, { color: j.ink }]}>Open Ayah Grammar Playground</Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
        <View style={styles.dividerWrap}>
          <OrnamentDivider />
        </View>
        <LockedPreview rows={['Quranic Arabic Lessons', 'Spaced Review', 'Nahw & Root Families', 'Hifz Memorisation']} />
      </View>
    </LargeTitle>
  );
}

/** Progress for guests. */
export function GuestProgress() {
  const inset = useTabContentInset();
  return (
    <LargeTitle title="Progress" right={<ProfileButton />} bottomInset={inset}>
      <LockedPreview rows={['Reading streak', 'Ayat read', 'This week', 'Memorisation']} />
    </LargeTitle>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  tryCard: { marginHorizontal: 20, padding: 18, gap: 8 },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 11.5, letterSpacing: 0.6 },
  tryTitle: { fontFamily: font.display, fontSize: 22 },
  tryBody: { fontFamily: font.reading, fontSize: 16, lineHeight: 22 },
  tryButtons: { gap: 8, marginTop: 4 },
  primaryBtn: { minHeight: 46, borderRadius: 23, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { fontFamily: font.uiSemiBold, fontSize: 14.5 },
  secondaryBtn: { minHeight: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  secondaryBtnText: { fontFamily: font.uiSemiBold, fontSize: 14 },
  dividerWrap: { paddingHorizontal: 20 },
});
