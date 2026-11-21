const { withInfoPlist } = require('expo/config-plugins');

module.exports = function withIpadOrientation(config) {
  return withInfoPlist(config, (modConfig) => {
    modConfig.modResults.UISupportedInterfaceOrientations = ['UIInterfaceOrientationPortrait'];
    modConfig.modResults['UISupportedInterfaceOrientations~ipad'] = [
      'UIInterfaceOrientationPortrait',
      'UIInterfaceOrientationPortraitUpsideDown',
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ];
    return modConfig;
  });
};
