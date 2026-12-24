// Every font the app bundles, keyed by the fontFamily string used in styles. Keys are the files' PostScript
// names, which iOS and SwiftUI look faces up by. Instrument Sans and Bricolage Grotesque draw English
// interface text (see resolveFont in type.ts); other languages use the system font.
export const fonts = {
  'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
  'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
  'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
  'InstrumentSans-Bold': require('../../assets/fonts/InstrumentSans-Bold.ttf'),
  'BricolageGrotesque-Bold': require('../../assets/fonts/BricolageGrotesque-Bold.ttf'),
  AmiriQuran: require('../../assets/fonts/AmiriQuran-Regular.ttf'),
  UthmanicHafs: require('../../assets/fonts/UthmanicHafs1Ver18.ttf'),
  ScheherazadeNew: require('../../assets/fonts/ScheherazadeNew-Regular.ttf'),
  SurahNames: require('../../assets/fonts/SurahNames.ttf'),
  NotoNastaliqUrdu: require('../../assets/fonts/NotoNastaliqUrdu.ttf'),
  'NotoKufiArabic-Regular': require('../../assets/fonts/NotoKufiArabic-Regular.ttf'),
  'NotoKufiArabic-SemiBold': require('../../assets/fonts/NotoKufiArabic-SemiBold.ttf'),
  'CrimsonPro-Regular': require('../../assets/fonts/CrimsonPro-Regular.ttf'),
  'CrimsonPro-SemiBold': require('../../assets/fonts/CrimsonPro-SemiBold.ttf'),
  // Ḥiṣn al-Muslim: its title and its adhkar (features/adhkar/bookFace.ts). Never for Quran.
  'ReemKufi-Bold': require('../../assets/fonts/ReemKufi-Bold.ttf'),
  'NotoNaskhArabic-Medium': require('../../assets/fonts/NotoNaskhArabic-Medium.ttf'),
};
