import { firstStep } from '../firstStep';

describe('firstStep', () => {
  it('opens the Mushaf for a fluent reader, with no account needed', () => {
    const s = firstStep('me', 'fluent');
    expect(s).toMatchObject({ href: '/reader/1', layout: 'mushaf', needsAccount: false });
  });

  it('starts a slow reader with word help, and a beginner with listening', () => {
    expect(firstStep('me', 'some')).toMatchObject({ layout: 'wordByWord', needsAccount: false });
    expect(firstStep('me', 'beginner')).toMatchObject({ layout: 'wordByWord', needsAccount: false });
    expect(firstStep('me', 'beginner').title).not.toEqual(firstStep('me', 'some').title);
  });

  it('sends a parent setting up a child to account creation and Add child', () => {
    expect(firstStep('child', null)).toMatchObject({ href: '/family/add', needsAccount: true });
  });

  it('gives "both" their own reading step and offers the child later', () => {
    const s = firstStep('both', 'fluent');
    expect(s.needsAccount).toBe(false);
    expect(s.layout).toBe('mushaf');
    expect(s.secondary?.label).toMatch(/child/i);
  });
});
