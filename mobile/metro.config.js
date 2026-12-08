// Learn more: https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// The Mushaf width tables (assets/data/*.widths, JSON inside) ship as assets, not as JavaScript:
// they stay out of the JS bundle and out of every over-the-air update that doesn't change them,
// and are read from disk when a face first needs them (src/features/reader/widthTableSource.ts).
config.resolver.assetExts.push('widths');

module.exports = config;
