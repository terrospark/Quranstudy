import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { copy } from '../../../copy';
import { withAlpha } from '../../../theme/contrast';
import { useJariya } from '../../../theme/theme';

/** The colours a drawing may use. All come from the theme, so a picture reads in light and dark. */
interface Inks {
  line: string;
  gold: string;
  teal: string;
  /** Faint grounds under the lines. */
  goldWash: string;
  tealWash: string;
}

/**
 * The lesson pictures (ADR 0030), drawn for Jariya on a 100 by 100 square. A name exists only when
 * its drawing does, so a card can never ask for a picture that is not there.
 */
const DRAWN = {
  house: (c: Inks) => (
    <>
      <Path d="M16 48L50 20l34 28v36H16z" fill={c.goldWash} stroke={c.line} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M8 54L50 18l42 36" fill="none" stroke={c.line} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M42 84V66a8 8 0 0116 0v18z" fill={c.teal} />
      <Rect x={24} y={56} width={11} height={11} rx={2} fill={c.gold} />
      <Rect x={65} y={56} width={11} height={11} rx={2} fill={c.gold} />
    </>
  ),
  door: (c: Inks) => (
    <>
      <Path d="M26 88V38a24 24 0 0148 0v50z" fill={c.tealWash} stroke={c.line} strokeWidth={3.5} strokeLinejoin="round" />
      <Path d="M34 88V40a16 16 0 0132 0v48M50 24v64M34 56h32" fill="none" stroke={c.teal} strokeWidth={3} />
      <Path d="M57 66a3.5 3.5 0 107 0 3.5 3.5 0 10-7 0" fill={c.gold} />
      <Path d="M16 88h68" stroke={c.line} strokeWidth={4} strokeLinecap="round" />
    </>
  ),
  book: (c: Inks) => (
    <>
      <Path d="M50 32C40 24 26 22 12 26v48c14-4 28-2 38 6 10-8 24-10 38-6V26c-14-4-28-2-38 6z" fill={c.goldWash} stroke={c.line} strokeWidth={3.5} strokeLinejoin="round" />
      <Path d="M50 32v48" stroke={c.line} strokeWidth={3} />
      <Path d="M21 40c7-1 14 0 20 4M21 52c7-1 14 0 20 4M79 40c-7-1-14 0-20 4M79 52c-7-1-14 0-20 4" fill="none" stroke={c.teal} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  pen: (c: Inks) => (
    <>
      <Path d="M68 14l18 18-46 46-24 6 6-24z" fill={c.tealWash} stroke={c.line} strokeWidth={3.5} strokeLinejoin="round" />
      <Path d="M58 24l18 18" stroke={c.line} strokeWidth={3} />
      <Path d="M16 84l8-14 6 6z" fill={c.gold} />
      <Path d="M44 88h40" stroke={c.gold} strokeWidth={3.5} strokeLinecap="round" />
    </>
  ),
  mountain: (c: Inks) => (
    <>
      <Path d="M6 82L40 24l18 30 10-14 26 42z" fill={c.goldWash} stroke={c.line} strokeWidth={3.5} strokeLinejoin="round" />
      <Path d="M40 24l-11 19 8 5 6-5 7 4z" fill={c.gold} />
      <Path d="M66 20a7 7 0 1014 0 7 7 0 10-14 0" fill={c.teal} />
    </>
  ),
} satisfies Record<string, (c: Inks) => ReactNode>;

export type PictureName = keyof typeof DRAWN;

/** What each picture shows, for a Learner who does not see it. */
const SHOWS: Record<PictureName, () => string> = {
  house: () => copy.pictureHouse,
  door: () => copy.pictureDoor,
  book: () => copy.pictureBook,
  pen: () => copy.picturePen,
  mountain: () => copy.pictureMountain,
};

export const pictureLabel = (name: PictureName) => SHOWS[name]();

/** One drawing. `hidden` leaves it out for a screen reader when the card around it already says what it shows. */
export function Picture({ name, size, hidden = false }: { name: PictureName; size: number; hidden?: boolean }) {
  const j = useJariya();
  const inks: Inks = { line: j.ink, gold: j.gold, teal: j.teal, goldWash: withAlpha(j.gold, 0.18), tealWash: withAlpha(j.teal, 0.16) };
  return (
    <View
      testID={`picture-${name}`}
      accessible={!hidden}
      accessibilityRole="image"
      accessibilityLabel={hidden ? undefined : pictureLabel(name)}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {DRAWN[name](inks)}
      </Svg>
    </View>
  );
}
