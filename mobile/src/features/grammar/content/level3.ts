import type { Chapter } from '../chapters';
import { LEVEL3A, LEVEL3A_PRACTICE } from './level3a';
import { LEVEL3B, LEVEL3B_PRACTICE } from './level3b';
import { LEVEL3C, LEVEL3C_PRACTICE } from './level3c';
import type { Raw } from './make';

/** Level 3 of the ladder: thirty-four steps, one for each lesson of the third book of the course. */
export const LEVEL3: readonly Chapter[] = [...LEVEL3A, ...LEVEL3B, ...LEVEL3C];

export const LEVEL3_PRACTICE: Record<string, readonly Raw[]> = {
  ...LEVEL3A_PRACTICE,
  ...LEVEL3B_PRACTICE,
  ...LEVEL3C_PRACTICE,
};
