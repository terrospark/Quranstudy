import { flags } from '../../src/config/flags';

describe('Feature flags', () => {
  it('exposes all expected feature flags', () => {
    expect(flags).toHaveProperty('family');
    expect(flags).toHaveProperty('roots');
    expect(flags).toHaveProperty('wordPath');
    expect(flags).toHaveProperty('quizVariants');
    expect(flags).toHaveProperty('prayer');
    expect(flags).toHaveProperty('reflections');
    expect(flags).toHaveProperty('algorithmLab');
    expect(flags).toHaveProperty('iosWidget');
    expect(flags).toHaveProperty('liveActivity');
    expect(flags).toHaveProperty('appIntents');
    expect(flags).toHaveProperty('androidWidget');
    expect(flags).toHaveProperty('twoPageSpread', true);
    expect(flags).toHaveProperty('onboarding', true);
  });
});
