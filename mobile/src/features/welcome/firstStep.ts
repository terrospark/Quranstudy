import { copy } from '../../copy';
import type { ArabicLevel, Audience } from '../../state/welcome';

export interface FirstStep {
  title: string;
  body: string;
  cta: string;
  /** Where the main button goes. */
  href: string;
  /** Needs an account: the main button opens sign-up instead of `href` for a guest. */
  needsAccount: boolean;
  /** The reader layout to switch to before opening `href`. */
  layout?: 'mushaf' | 'wordByWord';
  /** An optional second, quieter way forward. */
  secondary?: { label: string; href: string };
}

/**
 * The one thing to do first, chosen from who the app is for and how well they read Arabic.
 * Reading never needs an account; adding a child does.
 */
export function firstStep(audience: Audience, level: ArabicLevel | null): FirstStep {
  if (audience === 'child') {
    return {
      title: copy.firstStepChildTitle,
      body: copy.firstStepChildBody,
      cta: copy.firstStepChildCta,
      href: '/family/add',
      needsAccount: true,
      secondary: { label: copy.firstStepLookAround, href: '/today' },
    };
  }
  const own = ownStep(level);
  if (audience === 'both') {
    return { ...own, secondary: { label: copy.firstStepAddChildLater, href: '/today' } };
  }
  return own;
}

function ownStep(level: ArabicLevel | null): FirstStep {
  if (level === 'fluent') {
    return {
      title: copy.firstStepMushaf,
      body: copy.firstStepMushafBody,
      cta: copy.firstStepMushaf,
      href: '/reader/1',
      needsAccount: false,
      layout: 'mushaf',
    };
  }
  if (level === 'some') {
    return {
      title: copy.firstStepSomeTitle,
      body: copy.firstStepSomeBody,
      cta: copy.firstStepSomeCta,
      href: '/reader/1',
      needsAccount: false,
      layout: 'wordByWord',
    };
  }
  return {
    title: copy.firstStepListenTitle,
    body: copy.firstStepListenBody,
    cta: copy.firstStepListenCta,
    href: '/reader/1',
    needsAccount: false,
    layout: 'wordByWord',
  };
}
