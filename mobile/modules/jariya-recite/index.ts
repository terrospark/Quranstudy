// Local Expo module "JariyaRecite" (iOS and Android): the on-device recitation listener. The microphone
// feeds the bundled tajweed-v2 phoneme model (ios/Resources) natively; JS receives decoded symbols
// only, through src/native/jariyaRecite.ts, which is safe where the module is absent (Expo Go,
// older builds, Android).
export { hasReciteEngine } from '../../src/native/jariyaRecite';
