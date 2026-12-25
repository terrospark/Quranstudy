// Lets plain Node load the app's grammar TypeScript: adds the .ts extension and stubs app-only modules.
const STUBS = {
  'expo-router': 'export const router = {};',
  // The generated clip table uses Metro's require() for audio files, which plain Node cannot run.
  './voiceClips': 'export const CLIPS = {}; export const REAL = new Set(); export const READ_BY = {};',
};
export async function resolve(specifier, context, next) {
  if (STUBS[specifier] !== undefined) {
    return { url: 'data:text/javascript,' + encodeURIComponent(STUBS[specifier]), shortCircuit: true };
  }
  if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
    return next(specifier + '.ts', context);
  }
  return next(specifier, context);
}
