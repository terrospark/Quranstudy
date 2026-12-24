/** @type {import('@bacons/apple-targets/app.plugin').Config} */
module.exports = {
  type: 'widget',
  bundleIdentifier: '.HomeWidgets',
  displayName: 'Jariya',
  deploymentTarget: '16.4',
  frameworks: ['WidgetKit', 'SwiftUI'],
  entitlements: { 'com.apple.security.application-groups': ['group.org.alameenfoundation.jariya'] },
};
