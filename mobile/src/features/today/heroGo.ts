import type { DailyPortionState } from '../../api/types';
import { router } from '../../navigation/router';
import { openMemorizePortion } from '../portion/openMemorizePortion';

/** Where a hero's main button leads: both renderers run it the same way. */
export type HeroGo =
  | { kind: 'read'; path: string }
  | { kind: 'memorize' }
  /** The Today chooser, for a Learner who may finish by reading or by memorizing. */
  | { kind: 'choose' };

export function runHeroGo(go: HeroGo, state: DailyPortionState | undefined): void {
  if (go.kind === 'read') router.push(go.path as never);
  else if (go.kind === 'memorize') openMemorizePortion(state);
  else router.push('/portion/today' as never);
}
