import { Image, type ImageSourcePropType, View } from 'react-native';
import { copy } from '../../../copy';

/**
 * The lesson pictures (ADR 0030): one small toy village of wood, clay and cloth, made for Jariya.
 * Every scene is described in tools/pictures/village.py and drawn from there, so none is edited by
 * hand. A name exists only when its picture does, so a card can never ask for one that is not there.
 * People are wooden dolls without faces, and no picture has writing in it.
 * To add one: describe it in village.py, draw and export it (tools/pictures/README.md), then add it
 * here and say what it shows in `SHOWS` and shared/strings.
 */
const DRAWN = {
  house: require('../../../../assets/pictures/house.webp'),
  door: require('../../../../assets/pictures/door.webp'),
  book: require('../../../../assets/pictures/book.webp'),
  pen: require('../../../../assets/pictures/pen.webp'),
  mountain: require('../../../../assets/pictures/mountain.webp'),
  star: require('../../../../assets/pictures/star.webp'),
  moon: require('../../../../assets/pictures/moon.webp'),
  sun: require('../../../../assets/pictures/sun.webp'),
  sea: require('../../../../assets/pictures/sea.webp'),
  water: require('../../../../assets/pictures/water.webp'),
  cold: require('../../../../assets/pictures/cold.webp'),
  mosque: require('../../../../assets/pictures/mosque.webp'),
  desk: require('../../../../assets/pictures/desk.webp'),
  bookOnDesk: require('../../../../assets/pictures/bookOnDesk.webp'),
  city: require('../../../../assets/pictures/city.webp'),
  key: require('../../../../assets/pictures/key.webp'),
  car: require('../../../../assets/pictures/car.webp'),
  tree: require('../../../../assets/pictures/tree.webp'),
  school: require('../../../../assets/pictures/school.webp'),
  bed: require('../../../../assets/pictures/bed.webp'),
  room: require('../../../../assets/pictures/room.webp'),
  big: require('../../../../assets/pictures/big.webp'),
  small: require('../../../../assets/pictures/small.webp'),
  newJar: require('../../../../assets/pictures/newJar.webp'),
  oldJar: require('../../../../assets/pictures/oldJar.webp'),
  dawn: require('../../../../assets/pictures/dawn.webp'),
  makkah: require('../../../../assets/pictures/makkah.webp'),
  man: require('../../../../assets/pictures/man.webp'),
  woman: require('../../../../assets/pictures/woman.webp'),
  boy: require('../../../../assets/pictures/boy.webp'),
  girl: require('../../../../assets/pictures/girl.webp'),
  girlAndBoy: require('../../../../assets/pictures/girlAndBoy.webp'),
  student: require('../../../../assets/pictures/student.webp'),
  studentGirl: require('../../../../assets/pictures/studentGirl.webp'),
  teacher: require('../../../../assets/pictures/teacher.webp'),
  teacherWoman: require('../../../../assets/pictures/teacherWoman.webp'),
  father: require('../../../../assets/pictures/father.webp'),
  mother: require('../../../../assets/pictures/mother.webp'),
  he: require('../../../../assets/pictures/he.webp'),
  she: require('../../../../assets/pictures/she.webp'),
  they: require('../../../../assets/pictures/they.webp'),
  theyWomen: require('../../../../assets/pictures/theyWomen.webp'),
  calling: require('../../../../assets/pictures/calling.webp'),
  sitting: require('../../../../assets/pictures/sitting.webp'),
  praying: require('../../../../assets/pictures/praying.webp'),
  walking: require('../../../../assets/pictures/walking.webp'),
  tall: require('../../../../assets/pictures/tall.webp'),
  short: require('../../../../assets/pictures/short.webp'),
  on: require('../../../../assets/pictures/on.webp'),
  under: require('../../../../assets/pictures/under.webp'),
  behind: require('../../../../assets/pictures/behind.webp'),
  inFront: require('../../../../assets/pictures/inFront.webp'),
  inside: require('../../../../assets/pictures/inside.webp'),
  near: require('../../../../assets/pictures/near.webp'),
  far: require('../../../../assets/pictures/far.webp'),
  goingTo: require('../../../../assets/pictures/goingTo.webp'),
  comingFrom: require('../../../../assets/pictures/comingFrom.webp'),
  goingOut: require('../../../../assets/pictures/goingOut.webp'),
} satisfies Record<string, ImageSourcePropType>;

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

/** One picture. `hidden` leaves it out for a screen reader when the card around it already says what it shows. */
export function Picture({ name, size, hidden = false }: { name: PictureName; size: number; hidden?: boolean }) {
  return (
    <View
      testID={`picture-${name}`}
      accessible={!hidden}
      accessibilityRole="image"
      accessibilityLabel={hidden ? undefined : pictureLabel(name)}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'yes'}
    >
      <Image source={DRAWN[name]} style={{ width: size, height: size }} resizeMode="contain" fadeDuration={0} accessible={false} />
    </View>
  );
}
