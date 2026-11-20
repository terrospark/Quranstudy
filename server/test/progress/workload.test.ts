import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKLOAD,
  calculateNewWordLimit,
  dueQueueCap,
  type WorkloadConfig,
} from '../../src/progress/workload.js';

describe('calculateNewWordLimit (spec algo.txt:331-343)', () => {
  it('matches the exact backlog bands', () => {
    expect(calculateNewWordLimit(31, 5)).toBe(0);
    expect(calculateNewWordLimit(21, 5)).toBe(2);
    expect(calculateNewWordLimit(11, 5)).toBe(3);
    expect(calculateNewWordLimit(10, 5)).toBe(5);
  });

  it('never returns a negative or fractional count', () => {
    expect(calculateNewWordLimit(0, -3)).toBe(DEFAULT_WORKLOAD.minNewWords);
    expect(calculateNewWordLimit(0, 2.9)).toBe(2);
  });

  it('respects the configured min/new-word maximum', () => {
    const cfg: WorkloadConfig = { ...DEFAULT_WORKLOAD, maxNewWords: 3, minNewWords: 1 };
    expect(calculateNewWordLimit(0, 10, cfg)).toBe(3);
    expect(calculateNewWordLimit(40, 10, cfg)).toBe(1); // band says 0, floor says 1
  });
});

describe('dueQueueCap', () => {
  it('caps the visible queue at the configured review maximum (:317)', () => {
    expect(dueQueueCap(45)).toBe(30);
    expect(dueQueueCap(12)).toBe(12);
  });
});
