import type { Chapter } from '../chapters';
import { LEVEL2A, LEVEL2A_PRACTICE } from './level2a';
import { LEVEL2B, LEVEL2B_PRACTICE } from './level2b';
import { LEVEL2C, LEVEL2C_PRACTICE } from './level2c';
import type { Raw } from './make';

/** Level 2 of the ladder: thirty-one steps, one for each lesson of the second book of the course. */
export const LEVEL2: readonly Chapter[] = [...LEVEL2A, ...LEVEL2B, ...LEVEL2C];

export const LEVEL2_PRACTICE: Record<string, readonly Raw[]> = {
  ...LEVEL2A_PRACTICE,
  ...LEVEL2B_PRACTICE,
  ...LEVEL2C_PRACTICE,
};
