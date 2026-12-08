/**
 * @jest-environment node
 */
const { addRecitePodOptimisation, MARKER } = require('../../plugins/withRecitePodOptimised');

const PODFILE = `target 'Jariya' do
  use_expo_modules!

  post_install do |installer|
    react_native_post_install(
      installer,
      config[:reactNativePath],
      :mac_catalyst_enabled => false,
    )
  end
end
`;

describe('withRecitePodOptimised', () => {
  it('optimises the JariyaRecite pod in every configuration, inside post_install', () => {
    const out = addRecitePodOptimisation(PODFILE);
    const block = out.slice(out.indexOf('post_install do |installer|'));
    expect(block).toContain(MARKER);
    expect(block).toContain("next unless target.name == 'JariyaRecite'");
    expect(block).toContain("config.build_settings['SWIFT_OPTIMIZATION_LEVEL'] = '-O'");
    expect(block.indexOf(MARKER)).toBeLessThan(block.indexOf('react_native_post_install'));
    expect(out).toContain('use_expo_modules!');
  });

  it('is idempotent', () => {
    const once = addRecitePodOptimisation(PODFILE);
    expect(addRecitePodOptimisation(once)).toBe(once);
  });

  it('fails loudly when the Podfile has no post_install block', () => {
    expect(() => addRecitePodOptimisation("target 'Jariya' do\nend\n")).toThrow(/post_install/);
  });
});
