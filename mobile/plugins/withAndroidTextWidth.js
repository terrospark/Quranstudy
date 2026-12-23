// Expo config plugin: lay Android text out by the width React Native measured.
//
// On Android 15+ a TextView breaks its lines by the width of the ink, but React Native 0.88 measures by the
// advance width. Where the ink is wider, the last word wraps onto a line that was given no height and vanishes:
// "۞ وَلَوۡ" showed only the mark. React Native 0.89 fixes this itself (react/react-native#58280); remove this then.
// Its Android code is prebuilt, so the setting is made in the app theme, not in node_modules.
const { withAndroidStyles } = require('expo/config-plugins');

const STYLE = 'JariyaTextView';
const ATTRIBUTE = 'android:textViewStyle';

function addTextWidthStyle(xml) {
  const styles = xml.resources.style ?? [];
  const app = styles.find((style) => style.$.name === 'AppTheme');
  if (!app) throw new Error('withAndroidTextWidth: no AppTheme in styles.xml');
  app.item = app.item ?? [];
  const current = app.item.find((item) => item.$.name === ATTRIBUTE);
  if (current && current._ !== `@style/${STYLE}`) {
    throw new Error(`withAndroidTextWidth: AppTheme already sets ${ATTRIBUTE} to ${current._}`);
  }
  if (!current) app.item.push({ $: { name: ATTRIBUTE }, _: `@style/${STYLE}` });

  const off = (name) => ({ $: { name, 'tools:targetApi': '35' }, _: 'false' });
  xml.resources.$ = { ...xml.resources.$, 'xmlns:tools': 'http://schemas.android.com/tools' };
  xml.resources.style = [
    ...styles.filter((style) => style.$.name !== STYLE),
    {
      $: { name: STYLE, parent: 'Widget.AppCompat.TextView' },
      item: [off('android:useBoundsForWidth'), off('android:shiftDrawingOffsetForStartOverhang')],
    },
  ];
  return xml;
}

const withAndroidTextWidth = (config) =>
  withAndroidStyles(config, (cfg) => {
    cfg.modResults = addTextWidthStyle(cfg.modResults);
    return cfg;
  });

module.exports = withAndroidTextWidth;
module.exports.addTextWidthStyle = addTextWidthStyle;
module.exports.STYLE = STYLE;
