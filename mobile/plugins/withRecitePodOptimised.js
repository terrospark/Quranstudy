// Expo config plugin: compile the JariyaRecite pod with optimisation in every build configuration.
//
// Development builds use the Debug configuration, where CocoaPods sets SWIFT_OPTIMIZATION_LEVEL = -Onone on
// each pod target. The recitation listener's log-mel runs ~145x slower unoptimised (3.8 s of audio: 10 ms with
// -O, 1,470 ms with -Onone, measured with tests/parity), which puts seconds of lag behind every word and makes
// on-device testing meaningless. Target-level settings beat a podspec's pod_target_xcconfig, so this is set in
// the Podfile's post_install instead. Release builds are already optimised; this only changes Debug.
const { withPodfile } = require('expo/config-plugins');

const MARKER = '# jariya-recite: optimised in every configuration';
const SNIPPET = `
    ${MARKER}
    installer.pods_project.targets.each do |target|
      next unless target.name == 'JariyaRecite'
      target.build_configurations.each do |config|
        config.build_settings['SWIFT_OPTIMIZATION_LEVEL'] = '-O'
        config.build_settings['GCC_OPTIMIZATION_LEVEL'] = 's'
      end
    end
`;

function addRecitePodOptimisation(contents) {
  if (contents.includes(MARKER)) return contents;
  const anchor = /post_install do \|installer\|\n/;
  if (!anchor.test(contents)) {
    throw new Error('withRecitePodOptimised: no "post_install do |installer|" block in the Podfile');
  }
  return contents.replace(anchor, (line) => line + SNIPPET.replace(/^\n/, ''));
}

const withRecitePodOptimised = (config) =>
  withPodfile(config, (cfg) => {
    cfg.modResults.contents = addRecitePodOptimisation(cfg.modResults.contents);
    return cfg;
  });

module.exports = withRecitePodOptimised;
module.exports.addRecitePodOptimisation = addRecitePodOptimisation;
module.exports.MARKER = MARKER;
