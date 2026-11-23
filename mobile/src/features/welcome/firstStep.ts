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
      title: 'Let us set up your child',
      body: 'Create your free account, then add your child. They get their own gentle daily portion and you can follow their progress.',
      cta: 'Create your account',
      href: '/family/add',
      needsAccount: true,
      secondary: { label: 'Look around first', href: '/today' },
    };
  }
  const own = ownStep(level);
  if (audience === 'both') {
    return { ...own, secondary: { label: 'Add your child later from Settings', href: '/today' } };
  }
  return own;
}

function ownStep(level: ArabicLevel | null): FirstStep {
  if (level === 'fluent') {
    return {
      title: 'Open the Mushaf',
      body: 'Read page by page, just like the printed Quran. Tap the page any time to show the controls.',
      cta: 'Open the Mushaf',
      href: '/reader/1',
      needsAccount: false,
      layout: 'mushaf',
    };
  }
  if (level === 'some') {
    return {
      title: 'Read Al-Fatihah with help',
      body: 'Tap any word to hear it and see its meaning. Al-Fatihah is short, so it is a gentle place to begin.',
      cta: 'Start with Al-Fatihah',
      href: '/reader/1',
      needsAccount: false,
      layout: 'wordByWord',
    };
  }
  return {
    title: 'Listen and follow along',
    body: 'Start with Al-Fatihah. Press play, and each word lights up as it is recited, with its meaning underneath.',
    cta: 'Listen to Al-Fatihah',
    href: '/reader/1',
    needsAccount: false,
    layout: 'wordByWord',
  };
}
