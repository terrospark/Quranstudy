// Every font the app bundles, keyed by the fontFamily string used in styles. UI text and headings use the
// system font (see resolveFont in type.ts), so only the Arabic faces and the reading serif are here.
export const fonts = {
  AmiriQuran: require('../../assets/fonts/AmiriQuran-Regular.ttf'),
  UthmanicHafs: require('../../assets/fonts/UthmanicHafs1Ver18.ttf'),
  ScheherazadeNew: require('../../assets/fonts/ScheherazadeNew-Regular.ttf'),
  NotoNastaliqUrdu: require('../../assets/fonts/NotoNastaliqUrdu.ttf'),
  'NotoKufiArabic-Regular': require('../../assets/fonts/NotoKufiArabic-Regular.ttf'),
  'NotoKufiArabic-SemiBold': require('../../assets/fonts/NotoKufiArabic-SemiBold.ttf'),
  'CrimsonPro-Regular': require('../../assets/fonts/CrimsonPro-Regular.ttf'),
  'CrimsonPro-SemiBold': require('../../assets/fonts/CrimsonPro-SemiBold.ttf'),
};
