import type { DailyPortionSlice } from '../../api/types';
import type { StepKind } from '../../state/dailySession';

/** The steps for today, in order; a step with nothing to do is left out. */
export function buildSteps(ctx: { dueCount: number; rootsAvailable: boolean }): StepKind[] {
  const steps: StepKind[] = ['read'];
  if (ctx.dueCount > 0) steps.push('review');
  if (ctx.rootsAvailable) steps.push('root');
  steps.push('reflect');
  return steps;
}

/** Where reading starts: the first open ayah of the portion, else the Continue position, else Al-Fatiha. */
export function readStart(portion: DailyPortionSlice | null, lastReaderPath: string | null): string {
  if (portion && portion.keys.length > 0) {
    const key = portion.keys.find((k) => !portion.done.includes(k)) ?? portion.keys[0]!;
    const [chapter, verse] = key.split(':');
    return `/reader/${chapter}?verse=${verse}`;
  }
  return lastReaderPath ?? '/reader/1';
}

export function routeFor(kind: StepKind, readRoute: string): string {
  switch (kind) {
    case 'read':
      return readRoute;
    case 'review':
      return '/review';
    case 'root':
      return '/session/root';
    case 'reflect':
      return '/session/reflect';
  }
}
