// The runtime fingerprint says which installed builds a JS bundle fits. withAndroidTextWidth.js only sets how Android
// draws text: it changes nothing on iOS and nothing JS can depend on, so it must not make existing builds look
// incompatible. Its file is listed in .fingerprintignore; this takes its line out of the hashed app config.
// List a plugin here only if both of those are true of it.
const ANDROID_ONLY = ['./plugins/withAndroidTextWidth.js'];

/** @type {import('@expo/fingerprint').Config} */
module.exports = {
  fileHookTransform(source, chunk) {
    if (source.type !== 'contents' || source.id !== 'expoConfig') return chunk;
    const config = JSON.parse(chunk.toString());
    if (!Array.isArray(config.plugins)) return chunk;
    config.plugins = config.plugins.filter((plugin) => !ANDROID_ONLY.includes(plugin));
    return JSON.stringify(config);
  },
};
