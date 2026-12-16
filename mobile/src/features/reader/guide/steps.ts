import type { GuideTargetId } from './targets';

/** What a step lights up: a control, or a band of the page itself. */
export type StepTarget = GuideTargetId | 'page';

export interface GuideStep {
  id: string;
  /** Index into `shellText.tips`. */
  tip: number;
  target: StepTarget;
  /** The Learner practises pressing and holding the lit lines. */
  hold?: boolean;
}

/** Every step, in order. A step whose control is not on screen is left out. */
export const GUIDE_STEPS: readonly GuideStep[] = [
  { id: 'tap', tip: 0, target: 'page' },
  { id: 'hold', tip: 1, target: 'page', hold: true },
  { id: 'play', tip: 2, target: 'play' },
  { id: 'mode', tip: 3, target: 'mode' },
  { id: 'surah', tip: 4, target: 'surah' },
  { id: 'panel', tip: 5, target: 'panel' },
  { id: 'mic', tip: 6, target: 'mic' },
];

/**
 * The steps to show: the page steps always, a control's step only while that control is mounted
 * (the iPad rail has no "Aa Page"), and the microphone only when voice commands are in this build.
 */
export function guideSteps(voice: boolean, present: ReadonlySet<GuideTargetId>): GuideStep[] {
  return GUIDE_STEPS.filter((step) => {
    if (step.target === 'page') return true;
    if (step.target === 'mic' && !voice) return false;
    return present.has(step.target);
  });
}

/**
 * Where the guide is in `steps`. A step that has gone (its control unmounted) hands over to the next
 * one still shown, so the count never jumps backwards.
 */
export function stepIndex(steps: readonly GuideStep[], id: string): number {
  const at = steps.findIndex((step) => step.id === id);
  if (at >= 0) return at;
  const order = GUIDE_STEPS.findIndex((step) => step.id === id);
  const after = steps.findIndex((step) => GUIDE_STEPS.findIndex((s) => s.id === step.id) > order);
  return after >= 0 ? after : Math.max(steps.length - 1, 0);
}
