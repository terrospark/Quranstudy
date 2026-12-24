import { router } from '../../../navigation/router';
import { Pressable, StyleSheet, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { HeroBackdrop } from '../../today/HeroBackdrop';
import { heroColours } from '../../today/heroColours';
import { openChapter, waypointLabel } from '../route';
import type { TodayPlan } from './today';

export const STEADY_ROUTE = '/practice/grammar-steady';

/**
 * The one thing to do on the ladder today (ADR 0022): climb the next rung, with steadying offered
 * first when climbed rungs are due. A suggestion only: every rung stays open below.
 */
export function TodayCard({ plan }: { plan: TodayPlan }) {
  const j = useJariya();
  const c = heroColours(j);
  const { next, steady, first } = plan;
  const step = next ? copy.grammarRouteLesson(waypointLabel(next)) : null;
  return (
    <View testID="ladder-today" style={[styles.card, { backgroundColor: c.fill }]}>
      <HeroBackdrop fill={c.fill} ink={c.ink} metal={j.gold} />
      {next ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.eyebrow, { color: c.ink }]}>
          {`${first ? copy.ladderFirst : copy.ladderToday} · ${copy.ladderLevel(next.level)}`}
        </Text>
      ) : null}
      {next ? (
        <>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: c.ink }]}>
            {next.point}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: c.ink }]}>
            {step}
          </Text>
        </>
      ) : (
        <>
          <Text accessibilityRole="header" maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.title, { color: c.ink }]}>
            {copy.ladderTop}
          </Text>
          <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: c.ink }]}>
            {copy.ladderTopBody}
          </Text>
        </>
      )}
      {steady > 0 ? (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.line, { color: c.ink }]}>
          {copy.ladderSteadyBody}
        </Text>
      ) : null}
      <View style={styles.buttons}>
        {next ? (
          <Pressable
            testID="route-next"
            accessibilityRole="button"
            accessibilityLabel={`${copy.ladderClimb}: ${step}, ${next.point}`}
            onPress={() => {
              void haptics.select();
              openChapter(next);
            }}
            style={({ pressed }) => [styles.button, { backgroundColor: c.buttonFill }, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: c.buttonInk }]}>
              {copy.ladderClimb}
            </Text>
          </Pressable>
        ) : null}
        {steady > 0 ? (
          <Pressable
            testID="ladder-steady"
            accessibilityRole="button"
            onPress={() => {
              void haptics.select();
              router.push(STEADY_ROUTE as never);
            }}
            style={({ pressed }) => [
              styles.button,
              next ? { borderColor: c.ink, borderWidth: 1.5 } : { backgroundColor: c.buttonFill },
              pressed && styles.pressed,
            ]}
          >
            <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: next ? c.ink : c.buttonInk }]}>
              {copy.ladderSteady(steady)}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 22, padding: 16, gap: 8, overflow: 'hidden' },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  title: { fontFamily: font.display, fontSize: 22, lineHeight: 28 },
  line: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  button: { minHeight: 44, paddingHorizontal: 20, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.85 },
});
