import { StyleSheet } from 'react-native';
import { scale, type } from '../../theme/type';

export const sheet = StyleSheet.create({
  body: { padding: 24, gap: 16 },
  label: { fontFamily: type.uiMedium, fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase' },
  heading: { fontFamily: type.display, fontSize: scale.heading },
  crimsonHeading: { fontFamily: type.readingBold, fontSize: scale.heading },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: type.uiSemiBold, fontSize: 16 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { fontFamily: type.ui, fontSize: 16, flex: 1 },
  translationGroup: { fontFamily: type.uiMedium, fontSize: 13, marginTop: 6, marginBottom: 2 },
  translationRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  translationCheck: { width: 24, textAlign: 'center', fontSize: 18, fontFamily: type.uiSemiBold },
  // Unified Sheet Pattern (§3):
  sheetHeader: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontFamily: type.display,
    fontSize: 22,
    letterSpacing: -0.3,
  },
  sheetCrimsonTitle: {
    fontFamily: type.readingBold,
    fontSize: 22,
    letterSpacing: -0.2,
  },
  primaryActionContainer: {
    padding: 16,
    paddingBottom: 24,
  },
  primaryButton: {
    minHeight: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 24,
  },
  primaryButtonText: {
    fontFamily: type.uiSemiBold,
    fontSize: 16,
  },
});

