import { router } from '../../../navigation/router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { copy } from '../../../copy';
import { haptics } from '../../../haptics';
import { useJariya } from '../../../theme/theme';
import { MAX_FONT_SCALE, type as font } from '../../../theme/type';
import { AccessibleText as Text } from '../../../ui/AccessibleText';
import { HeroBackdrop } from '../../today/HeroBackdrop';
import { heroColours } from '../../today/heroColours';
import { coverPicture } from '../content/pictures';
import { openChapter, waypointLabel } from '../route';
import { hueOf, StarStage } from '../StarStage';
import type { TodayPlan } from './today';

export const STEADY_ROUTE = '/practice/grammar-steady';

/** How far the step's picture stands out above the card. */
const POP = 34;

/**
 * The one thing to do on the ladder today (ADR 0022): climb the next rung, with steadying offered
 * first when climbed rungs are due. A suggestion only: every rung stays open below. The step's own
 * picture stands on the card and rises out of its top edge.
 */
export function TodayCard({ plan, started }: { plan: TodayPlan; started: boolean }) {
  const j = useJariya();
  const c = heroColours(j);
  const { next, steady, first } = plan;
  const { width, fontScale } = useWindowDimensions();
  // Very large text needs the whole width, so the picture steps aside for it.
  const picture = next && fontScale < 1.6 ? coverPicture(next.id) : null;
  const size = width < 360 ? 96 : 140;
  const step = next ? copy.grammarRouteLesson(waypointLabel(next)) : null;
  return (
    <View testID="ladder-today" style={picture ? styles.popped : undefined}>
      <View style={[styles.card, { backgroundColor: c.fill }]}>
        {picture ? null : <HeroBackdrop fill={c.fill} ink={c.ink} metal={j.gold} />}
        <View style={picture ? { paddingEnd: size - 12, minHeight: size - POP } : undefined}>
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
        </View>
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
              accessibilityLabel={`${started ? copy.ladderGoOn : copy.ladderClimb}: ${step}, ${next.point}`}
              onPress={() => {
                void haptics.select();
                openChapter(next);
              }}
              style={({ pressed }) => [styles.button, { backgroundColor: c.buttonFill }, pressed && styles.pressed]}
            >
              <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.buttonText, { color: c.buttonInk }]}>
                {started ? copy.ladderGoOn : copy.ladderClimb}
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
      {picture && next ? (
        <View style={styles.picture} pointerEvents="none">
          <StarStage use={picture} size={size} hue={hueOf(next.id)} hidden />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  popped: { paddingTop: POP },
  picture: { position: 'absolute', top: 0, end: 6 },
  card: { borderRadius: 22, padding: 16, gap: 8, overflow: 'hidden' },
  eyebrow: { fontFamily: font.uiSemiBold, fontSize: 13, lineHeight: 18 },
  title: { fontFamily: font.display, fontSize: 24, lineHeight: 30, marginVertical: 4 },
  line: { fontFamily: font.ui, fontSize: 14, lineHeight: 20 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 6 },
  button: { minHeight: 48, paddingHorizontal: 24, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontFamily: font.uiSemiBold, fontSize: 15, lineHeight: 20 },
  pressed: { opacity: 0.85 },
});
