/**
 * @jest-environment node
 */
const { removeDevLauncherEntries } = require('../../plugins/withStorePlist');

describe('withStorePlist config plugin', () => {
  it("takes out the developer launcher's local-network entries and nothing else", () => {
    expect(
      removeDevLauncherEntries({
        NSCameraUsageDescription: 'camera',
        NSBonjourServices: ['_expo._tcp'],
        NSLocalNetworkUsageDescription: 'Expo Dev Launcher uses the local network to discover servers.',
      }),
    ).toEqual({ NSCameraUsageDescription: 'camera' });
  });

  it("keeps the app's own services and text", () => {
    const own = { NSBonjourServices: ['_jariya._tcp'], NSLocalNetworkUsageDescription: 'Jariya finds the family tablet.' };
    expect(removeDevLauncherEntries({ ...own, NSBonjourServices: ['_expo._tcp', '_jariya._tcp'] })).toEqual(own);
  });
});
