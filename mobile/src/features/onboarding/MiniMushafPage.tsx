import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { AccessibleText as Text } from '../../ui/AccessibleText';
import { palette } from '../../theme/palettes';
import { type as fontType } from '../../theme/type';
import type { OnboardingTheme } from './onboardingStore';

const FATIHA_LINES = [
  'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ﴿١﴾',
  'الْحَمْدُ لِلَّهِ رَبِّ الْعَالَمِينَ ﴿٢﴾',
  'الرَّحْمَٰنِ الرَّحِيمِ ﴿٣﴾ مَالِكِ يَوْمِ الدِّينِ ﴿٤﴾',
  'إِيَّاكَ نَعْبُدُ وَإِيَّاكَ نَسْتَعِينُ ﴿٥﴾',
  'اهْدِنَا الصِّرَاطَ الْمُسْتَقِيمَ ﴿٦﴾',
  'صِرَاطَ الَّذِينَ أَنْعَمْتَ عَلَيْهِمْ',
  'غَيْرِ الْمَغْضُوبِ عَلَيْهِمْ وَلَا الضَّالِّينَ ﴿٧﴾',
];

interface Props {
  theme: OnboardingTheme;
  testID?: string;
}

export const MiniMushafPage = memo(function MiniMushafPage({ theme, testID = 'mini-mushaf-page' }: Props) {
  const isDark = theme !== 'limestone';
  const colors = palette(theme, isDark);

  return (
    <View
      testID={testID}
      style={[
        styles.outerContainer,
        {
          backgroundColor: colors.bg,
          borderColor: colors.hairline,
        },
      ]}
    >
      {/* Authentic Page Sheet */}
      <View
        style={[
          styles.pageSheet,
          {
            backgroundColor: colors.page,
            borderColor: colors.hairline,
          },
        ]}
      >
        {/* Double Inner Frame */}
        <View style={[styles.innerFrame, { borderColor: colors.hairline }]}>
          {/* Running Head */}
          <View style={[styles.runningHead, { borderBottomColor: colors.hairline }]}>
            <Text style={[styles.headText, { color: colors.quiet }]}>الجزء ١</Text>
            <Text style={[styles.headCenterText, { color: colors.illumination }]}>۞</Text>
            <Text style={[styles.headText, { color: colors.quiet }]}>سُورَةُ الفَاتِحَةِ</Text>
          </View>

          {/* Golden Surah Title Header Cartouche */}
          <View
            style={[
              styles.surahBanner,
              {
                borderColor: colors.illumination,
                backgroundColor: isDark ? `${colors.illumination}18` : `${colors.illumination}12`,
              },
            ]}
          >
            <Text style={[styles.surahBannerText, { color: colors.illumination }]}>
              سُورَةُ الفَاتِحَةِ
            </Text>
          </View>

          {/* Sacred Quran Lines */}
          <View style={styles.linesContainer}>
            {FATIHA_LINES.map((line, index) => (
              <Text
                key={index}
                accessibilityLanguage="ar"
                style={[
                  styles.quranLine,
                  {
                    color: colors.ink,
                  },
                ]}
              >
                {line}
              </Text>
            ))}
          </View>

          {/* Page Footer */}
          <View style={[styles.pageFooter, { borderTopColor: colors.hairline }]}>
            <Text style={[styles.footerPageNumber, { color: colors.quiet }]}>١</Text>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  outerContainer: {
    width: '100%',
    maxWidth: 320,
    aspectRatio: 0.72,
    borderRadius: 20,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 4,
  },
  pageSheet: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 8,
  },
  innerFrame: {
    width: '100%',
    height: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    justifyContent: 'space-between',
  },
  runningHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 4,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headText: {
    fontFamily: fontType.uiMedium,
    fontSize: 10,
  },
  headCenterText: {
    fontSize: 11,
  },
  surahBanner: {
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 4,
    marginVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  surahBannerText: {
    fontFamily: fontType.display,
    fontSize: 14,
    textAlign: 'center',
  },
  linesContainer: {
    flex: 1,
    justifyContent: 'space-around',
    paddingVertical: 4,
  },
  quranLine: {
    fontFamily: 'UthmanicHafs',
    fontSize: 12.5,
    lineHeight: 20,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  pageFooter: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  footerPageNumber: {
    fontFamily: fontType.uiMedium,
    fontSize: 11,
  },
});
