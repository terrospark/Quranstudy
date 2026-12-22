import { View } from 'react-native';
import Svg from 'react-native-svg';
import { copy } from '../../../copy';
import { useJariya } from '../../../theme/theme';
import { inksOf } from './ink';
import { PEOPLE } from './people';
import { PLACES } from './places';
import { THINGS } from './things';

/**
 * The lesson pictures (ADR 0030), drawn for Jariya on a 100 by 100 square. A name exists only when
 * its drawing does, so a card can never ask for a picture that is not there. People have no faces.
 * To add one: draw it in things, people or places, then say what it shows in `SHOWS` and shared/strings.
 */
const DRAWN = { ...THINGS, ...PEOPLE, ...PLACES };

export type PictureName = keyof typeof DRAWN;
export const PICTURE_NAMES = Object.keys(DRAWN) as PictureName[];

/** What each picture shows, for a Learner who does not see it. */
const SHOWS: Record<PictureName, () => string> = {
  house: () => copy.pictureHouse,
  door: () => copy.pictureDoor,
  book: () => copy.pictureBook,
  pen: () => copy.picturePen,
  mountain: () => copy.pictureMountain,
  star: () => copy.pictureStar,
  moon: () => copy.pictureMoon,
  sun: () => copy.pictureSun,
  sea: () => copy.pictureSea,
  water: () => copy.pictureWater,
  cold: () => copy.pictureCold,
  mosque: () => copy.pictureMosque,
  desk: () => copy.pictureDesk,
  bookOnDesk: () => copy.pictureBookOnDesk,
  city: () => copy.pictureCity,
  key: () => copy.pictureKey,
  car: () => copy.pictureCar,
  tree: () => copy.pictureTree,
  school: () => copy.pictureSchool,
  bed: () => copy.pictureBed,
  room: () => copy.pictureRoom,
  big: () => copy.pictureBig,
  small: () => copy.pictureSmall,
  newJar: () => copy.pictureNewJar,
  oldJar: () => copy.pictureOldJar,
  dawn: () => copy.pictureDawn,
  makkah: () => copy.pictureMakkah,
  man: () => copy.pictureMan,
  woman: () => copy.pictureWoman,
  boy: () => copy.pictureBoy,
  girl: () => copy.pictureGirl,
  girlAndBoy: () => copy.pictureGirlAndBoy,
  student: () => copy.pictureStudent,
  studentGirl: () => copy.pictureStudentGirl,
  teacher: () => copy.pictureTeacher,
  teacherWoman: () => copy.pictureTeacherWoman,
  father: () => copy.pictureFather,
  mother: () => copy.pictureMother,
  he: () => copy.pictureHe,
  she: () => copy.pictureShe,
  they: () => copy.pictureThey,
  theyWomen: () => copy.pictureTheyWomen,
  calling: () => copy.pictureCalling,
  sitting: () => copy.pictureSitting,
  praying: () => copy.picturePraying,
  walking: () => copy.pictureWalking,
  tall: () => copy.pictureTall,
  short: () => copy.pictureShort,
  on: () => copy.pictureOn,
  under: () => copy.pictureUnder,
  behind: () => copy.pictureBehind,
  inFront: () => copy.pictureInFront,
  inside: () => copy.pictureInside,
  near: () => copy.pictureNear,
  far: () => copy.pictureFar,
  goingTo: () => copy.pictureGoingTo,
  comingFrom: () => copy.pictureComingFrom,
  goingOut: () => copy.pictureGoingOut,
};

export const pictureLabel = (name: PictureName) => SHOWS[name]();

/** One drawing. `hidden` leaves it out for a screen reader when the card around it already says what it shows. */
export function Picture({ name, size, hidden = false }: { name: PictureName; size: number; hidden?: boolean }) {
  const j = useJariya();
  return (
    <View
      testID={`picture-${name}`}
      accessible={!hidden}
      accessibilityRole="image"
      accessibilityLabel={hidden ? undefined : pictureLabel(name)}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        {DRAWN[name](inksOf(j))}
      </Svg>
    </View>
  );
}
