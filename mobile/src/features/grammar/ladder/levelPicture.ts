import type { PictureUse } from '../content/pictures';
import type { LevelId } from '../route';

/** One picture stands for each level: a door to start at, then a house, a school and a mosque. */
const LEVEL_PICTURES: Record<LevelId, PictureUse> = {
  0: { name: 'door', size: 'big' },
  1: { name: 'house', size: 'big' },
  2: { name: 'school', size: 'big' },
  3: { name: 'mosque', size: 'big' },
};

export function levelPicture(level: LevelId): PictureUse {
  return LEVEL_PICTURES[level];
}
