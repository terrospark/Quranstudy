import 'package:flutter/material.dart';

/// Font family for Quran text. The font file is bundled under assets/fonts
/// (see docs/CREDITS.md). Falls back to the platform Arabic font if missing.
const quranFontFamily = 'UthmanicHafs';

class AppTheme {
  static const _seed = Color(0xFF1F6F5C); // calm green

  static ThemeData light() => ThemeData(
    colorScheme: ColorScheme.fromSeed(seedColor: _seed),
    useMaterial3: true,
  );

  static ThemeData dark() => ThemeData(
    colorScheme: ColorScheme.fromSeed(
      seedColor: _seed,
      brightness: Brightness.dark,
    ),
    useMaterial3: true,
  );
}
