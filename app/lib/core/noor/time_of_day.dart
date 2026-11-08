import 'dart:ui';

import 'package:jariya/core/noor/noor_theme.dart';

enum DayBand { fajr, midday, maghrib, night }

/// Band for the device clock: Fajr 04:00-10:59, midday 11:00-15:59,
/// Maghrib 16:00-19:59, night 20:00-03:59.
DayBand dayBandAt(DateTime t) {
  final h = t.hour;
  if (h >= 4 && h < 11) return DayBand.fajr;
  if (h >= 11 && h < 16) return DayBand.midday;
  if (h >= 16 && h < 20) return DayBand.maghrib;
  return DayBand.night;
}

String dayBandLabel(DayBand band) => switch (band) {
  DayBand.fajr => 'AFTER FAJR',
  DayBand.midday => 'MIDDAY',
  DayBand.maghrib => 'AFTER MAGHRIB',
  DayBand.night => 'NIGHT',
};

Color dayBandTint(DayBand band) => switch (band) {
  DayBand.fajr => NoorTheme.defaultTintFajr,
  DayBand.midday => NoorTheme.defaultTintMidday,
  DayBand.maghrib => NoorTheme.defaultTintMaghrib,
  DayBand.night => NoorTheme.defaultTintNight,
};
