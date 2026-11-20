const isTest = typeof process !== 'undefined' && process.env?.NODE_ENV === 'test' && !process.env.JEST_STRICT_FLAGS;

export const flags = {
  family: isTest ? true : false,
  roots: isTest ? true : false,
  wordPath: isTest ? true : false,
  quizVariants: isTest ? true : false,
  prayer: isTest ? true : false,
  reflections: isTest ? true : false,
  algorithmLab: typeof __DEV__ !== 'undefined' ? __DEV__ : false,
  iosWidget: false,
  liveActivity: false,
  appIntents: false,
  androidWidget: false,
  twoPageSpread: true,
  onboarding: true,
};
