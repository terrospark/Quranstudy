// Expo config plugin: keep the developer launcher's local-network texts out of store builds.
//
// expo-dev-client asks for the local network so a development build can find a computer. Its own clean-up script did
// not take the entries out of the TestFlight builds we inspected, so a Learner could have been shown "Expo Dev
// Launcher uses the local network…". Store profiles in eas.json set JARIYA_STORE_BUILD=1; other builds are untouched.
const { withInfoPlist } = require('expo/config-plugins');

const DEV_SERVICE = '_expo._tcp';

/** Pure transform (exported for tests). Only the launcher's own entries are removed. */
function removeDevLauncherEntries(infoPlist) {
  const plist = { ...infoPlist };
  if (Array.isArray(plist.NSBonjourServices)) {
    const others = plist.NSBonjourServices.filter((s) => s.toLowerCase().replace(/\.$/, '') !== DEV_SERVICE);
    if (others.length) plist.NSBonjourServices = others;
    else delete plist.NSBonjourServices;
  }
  if (/Expo Dev Launcher/.test(plist.NSLocalNetworkUsageDescription ?? '')) delete plist.NSLocalNetworkUsageDescription;
  return plist;
}

const withStorePlist = (config) => {
  if (process.env.JARIYA_STORE_BUILD !== '1') return config;
  return withInfoPlist(config, (cfg) => {
    cfg.modResults = removeDevLauncherEntries(cfg.modResults);
    return cfg;
  });
};

module.exports = withStorePlist;
module.exports.removeDevLauncherEntries = removeDevLauncherEntries;
