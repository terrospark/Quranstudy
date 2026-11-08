import 'package:flutter/material.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Noor-specific values that do not fit in [ThemeData].
class NoorTheme extends ThemeExtension<NoorTheme> {
  const NoorTheme({
    this.effects = true,
    this.tintFajr = defaultTintFajr,
    this.tintMidday = defaultTintMidday,
    this.tintMaghrib = defaultTintMaghrib,
    this.tintNight = defaultTintNight,
  });

  static const defaultTintFajr = Color(0xFF16233A);
  static const defaultTintMidday = Color(0xFF26241F);
  static const defaultTintMaghrib = Color(0xFF33271A);
  static const defaultTintNight = Color(0xFF1A1B3A);

  final bool effects;
  final Color tintFajr;
  final Color tintMidday;
  final Color tintMaghrib;
  final Color tintNight;

  // ThemeExtension lookup helper; a constructor cannot return the inherited theme.
  // ignore: prefer_constructors_over_static_methods
  static NoorTheme of(BuildContext context) =>
      Theme.of(context).extension<NoorTheme>() ?? const NoorTheme();

  @override
  NoorTheme copyWith({
    bool? effects,
    Color? tintFajr,
    Color? tintMidday,
    Color? tintMaghrib,
    Color? tintNight,
  }) => NoorTheme(
    effects: effects ?? this.effects,
    tintFajr: tintFajr ?? this.tintFajr,
    tintMidday: tintMidday ?? this.tintMidday,
    tintMaghrib: tintMaghrib ?? this.tintMaghrib,
    tintNight: tintNight ?? this.tintNight,
  );

  @override
  NoorTheme lerp(ThemeExtension<NoorTheme>? other, double t) {
    if (other is! NoorTheme) return this;
    return NoorTheme(
      effects: t < 0.5 ? effects : other.effects,
      tintFajr: Color.lerp(tintFajr, other.tintFajr, t)!,
      tintMidday: Color.lerp(tintMidday, other.tintMidday, t)!,
      tintMaghrib: Color.lerp(tintMaghrib, other.tintMaghrib, t)!,
      tintNight: Color.lerp(tintNight, other.tintNight, t)!,
    );
  }
}

TextStyle _sora(double size, {double? height}) => TextStyle(
  fontFamily: NoorFonts.sora,
  fontWeight: FontWeight.w600,
  fontSize: size,
  height: height,
  color: NoorColors.white,
);

TextStyle _inter(double size, FontWeight w, {Color color = NoorColors.white}) =>
    TextStyle(fontFamily: NoorFonts.inter, fontWeight: w, fontSize: size, color: color);

/// The one dark theme. [effects] feeds [NoorTheme.effects].
ThemeData noorTheme({bool effects = true}) {
  const scheme = ColorScheme.dark(
    primary: NoorColors.sky,
    onPrimary: NoorColors.charcoal,
    secondary: NoorColors.silver,
    onSecondary: NoorColors.charcoal,
    surface: NoorColors.surface,
    onSurface: NoorColors.white,
    onSurfaceVariant: NoorColors.grey,
    outline: NoorColors.line,
    outlineVariant: NoorColors.line,
    error: Color(0xFFF28B82),
    onError: NoorColors.charcoal,
  );
  final textTheme = TextTheme(
    displaySmall: _sora(36, height: 1.15),
    headlineMedium: _sora(28, height: 1.2),
    headlineSmall: _sora(24, height: 1.25),
    titleLarge: _sora(20, height: 1.3),
    titleMedium: _sora(18, height: 1.3),
    titleSmall: _inter(14, FontWeight.w600),
    bodyLarge: _inter(16, FontWeight.w400),
    bodyMedium: _inter(15, FontWeight.w400),
    bodySmall: _inter(13, FontWeight.w400, color: NoorColors.grey),
    labelLarge: _inter(14, FontWeight.w600),
    labelMedium: _inter(12, FontWeight.w500, color: NoorColors.silver),
    labelSmall: _inter(11, FontWeight.w500, color: NoorColors.grey),
  );
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    colorScheme: scheme,
    scaffoldBackgroundColor: NoorColors.charcoal,
    canvasColor: NoorColors.charcoal,
    fontFamily: NoorFonts.inter,
    textTheme: textTheme,
    dividerColor: NoorColors.line,
    appBarTheme: AppBarTheme(
      backgroundColor: NoorColors.charcoal,
      foregroundColor: NoorColors.white,
      elevation: 0,
      scrolledUnderElevation: 0,
      titleTextStyle: _sora(18),
    ),
    cardTheme: CardThemeData(
      color: NoorColors.surface,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r20),
        side: const BorderSide(color: NoorColors.line),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: NoorColors.white,
        foregroundColor: NoorColors.charcoal,
        disabledBackgroundColor: NoorColors.line,
        disabledForegroundColor: NoorColors.grey,
        minimumSize: const Size(52, 52),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
        shape: const StadiumBorder(),
        textStyle: _inter(16, FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        backgroundColor: NoorColors.glassFill,
        foregroundColor: NoorColors.white,
        minimumSize: const Size(52, 52),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
        side: const BorderSide(color: NoorColors.glassLine),
        shape: const StadiumBorder(),
        textStyle: _inter(16, FontWeight.w600),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: NoorColors.sky,
        minimumSize: const Size(44, 44),
        shape: const StadiumBorder(),
        textStyle: _inter(14, FontWeight.w600),
      ),
    ),
    progressIndicatorTheme: const ProgressIndicatorThemeData(
      color: NoorColors.sky,
      linearTrackColor: NoorColors.line,
      circularTrackColor: NoorColors.line,
    ),
    listTileTheme: ListTileThemeData(
      iconColor: NoorColors.silver,
      titleTextStyle: _inter(16, FontWeight.w500),
      subtitleTextStyle: _inter(13, FontWeight.w400, color: NoorColors.grey),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(NoorRadii.r16)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: NoorColors.glassFill,
      side: const BorderSide(color: NoorColors.glassLine),
      shape: const StadiumBorder(),
      labelStyle: _inter(13, FontWeight.w500, color: NoorColors.silver),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: NoorColors.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r24),
        side: const BorderSide(color: NoorColors.line),
      ),
      titleTextStyle: _sora(20),
      contentTextStyle: _inter(15, FontWeight.w400, color: NoorColors.silver),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: NoorColors.glassFill,
      labelStyle: _inter(14, FontWeight.w400, color: NoorColors.grey),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: const BorderSide(color: NoorColors.line),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: const BorderSide(color: NoorColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: const BorderSide(color: NoorColors.sky),
      ),
    ),
    extensions: [NoorTheme(effects: effects)],
  );
}
