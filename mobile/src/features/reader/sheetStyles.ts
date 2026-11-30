import { StyleSheet } from 'react-native';

export const sheet = StyleSheet.create({
  body: { padding: 24, gap: 16 },
  label: { fontFamily: 'Inter-Medium', fontSize: 13, letterSpacing: 0.4, textTransform: 'uppercase' },
  heading: { fontFamily: 'Fraunces-SemiBold', fontSize: 22 },
  /** The line under a sheet's heading; pulled up so the pair reads as one block. */
  subtitle: { fontFamily: 'Inter-Regular', fontSize: 14, lineHeight: 20, marginTop: -10 },
  button: {
    minHeight: 48,
    borderRadius: 24,
    paddingHorizontal: 20,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: 'Inter-SemiBold', fontSize: 16 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { fontFamily: 'Inter-Regular', fontSize: 16, flex: 1 },
  translationGroup: { fontFamily: 'Inter-Medium', fontSize: 13, marginTop: 6, marginBottom: 2 },
  translationRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  translationCheck: { width: 24, textAlign: 'center', fontSize: 18, fontFamily: 'Inter-SemiBold' },
});
