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
    extensions: [NoorTheme(effects: effects)],
  );
}
