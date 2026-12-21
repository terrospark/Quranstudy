import { showMakeItYours } from '../makeItYours';

const base = { fresh: true, lookDismissed: false, isChild: false, dayCompleted: true };

describe('showMakeItYours', () => {
  it('shows after a new Learner finishes the first day', () => {
    expect(showMakeItYours(base)).toBe(true);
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
