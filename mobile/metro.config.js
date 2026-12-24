// Learn more: https://docs.expo.dev/guides/customizing-metro/
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Mushaf width tables (assets/data/*.widths, JSON inside) ship as assets, not as JavaScript:
// they stay out of the JS bundle and out of every over-the-air update that doesn't change them,
// and are read from disk when a face first needs them (src/features/reader/widthTableSource.ts).
// The outlines of the taught words (assets/data/*.outlines) are kept out for the same reason
// (src/features/grammar/outlineSource.ts).
config.resolver.assetExts.push('widths', 'outlines');

// Browser build only: @expo/ui/swift-ui creates native views when it loads, which throws in a
// browser, so web gets a stub whose components render nothing. iOS and Android resolve as before.
const SWIFT_UI_STUB = path.resolve(__dirname, 'src/web/swiftUIStub.js');
const upstreamResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (platform === 'web' && (moduleName === '@expo/ui/swift-ui' || moduleName.startsWith('@expo/ui/swift-ui/'))) {
    return { type: 'sourceFile', filePath: SWIFT_UI_STUB };
  }
  return upstreamResolve ? upstreamResolve(context, moduleName, platform) : context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
