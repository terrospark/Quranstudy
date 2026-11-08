import 'package:flutter/material.dart';
import 'package:jariya/core/noor/noor_theme.dart';

/// Font family for Quran text, bundled under assets/fonts (see docs/CREDITS.md).
const quranFontFamily = 'AmiriQuran';

/// The app is dark only; both constructors return the Noor theme.
class AppTheme {
  static ThemeData light() => noorTheme();

  static ThemeData dark() => noorTheme();
}
