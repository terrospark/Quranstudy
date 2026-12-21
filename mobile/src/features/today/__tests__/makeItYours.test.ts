import { showMakeItYours } from '../makeItYours';

const base = { fresh: true, lookDismissed: false, isChild: false, dayCompleted: true };

describe('showMakeItYours', () => {
  it('shows after a new Learner finishes the first day', () => {
    expect(showMakeItYours(base)).toBe(true);
  });

  it('shows to a guest (no Learner) without waiting for a finished day', () => {
    expect(showMakeItYours({ ...base, hasLearner: false, dayCompleted: false })).toBe(true);
  });

  it.each([
    ['a guest on a child device', { hasLearner: false, isChild: true }],
    ['a guest whose welcome was skipped', { hasLearner: false, fresh: false }],
    ['a guest who already closed it', { hasLearner: false, lookDismissed: true }],
  ])('is hidden for %s', (_name, over) => {
    expect(showMakeItYours({ ...base, dayCompleted: false, ...over })).toBe(false);
  });

  it.each([
    ['this is a child device', { isChild: true }],
    ['the welcome was skipped (not fresh)', { fresh: false }],
    ['the card was already dismissed', { lookDismissed: true }],
    ['the day is not finished yet', { dayCompleted: false }],
  ])('is hidden when %s', (_name, over) => {
    expect(showMakeItYours({ ...base, ...over })).toBe(false);
  });
});
