import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:jariya/core/noor/time_of_day.dart';
import 'package:jariya/core/noor/tokens.dart';

enum JariyaFamily { noor, nightGold }

/// Colour roles, glass and sky tints for one theme variant.
class JariyaTheme extends ThemeExtension<JariyaTheme> {
  const JariyaTheme({
    required this.family,
    required this.brightness,
    required this.bg,
    required this.ink,
    required this.soft,
    required this.muted,
    required this.accent,
    required this.buttonFill,
    required this.buttonInk,
    required this.ringTrack,
    required this.glassTop,
    required this.glassBottom,
    required this.glassEdge,
    required this.glassHighlight,
    required this.glassShadow,
    required this.skyTints,
    this.effects = true,
  });

  final JariyaFamily family;
  final Brightness brightness;
  final Color bg;
  final Color ink;
  final Color soft;
  final Color muted;
  final Color accent;
  final Color buttonFill;
  final Color buttonInk;
  final Color ringTrack;
  final Color glassTop;
  final Color glassBottom;
  final Color glassEdge;
  final Color glassHighlight;
  final List<BoxShadow> glassShadow;
  final Map<DayBand, Color> skyTints;

  /// False when glass should fall back to solid surfaces.
  final bool effects;

  /// Opaque card/sheet colour: the glass fill laid over [bg].
  Color get surface => Color.alphaBlend(glassTop, bg);

  @override
  JariyaTheme copyWith({
    JariyaFamily? family,
    Brightness? brightness,
    Color? bg,
    Color? ink,
    Color? soft,
    Color? muted,
    Color? accent,
    Color? buttonFill,
    Color? buttonInk,
    Color? ringTrack,
    Color? glassTop,
    Color? glassBottom,
    Color? glassEdge,
    Color? glassHighlight,
    List<BoxShadow>? glassShadow,
    Map<DayBand, Color>? skyTints,
    bool? effects,
  }) => JariyaTheme(
    family: family ?? this.family,
    brightness: brightness ?? this.brightness,
    bg: bg ?? this.bg,
    ink: ink ?? this.ink,
    soft: soft ?? this.soft,
    muted: muted ?? this.muted,
    accent: accent ?? this.accent,
    buttonFill: buttonFill ?? this.buttonFill,
    buttonInk: buttonInk ?? this.buttonInk,
    ringTrack: ringTrack ?? this.ringTrack,
    glassTop: glassTop ?? this.glassTop,
    glassBottom: glassBottom ?? this.glassBottom,
    glassEdge: glassEdge ?? this.glassEdge,
    glassHighlight: glassHighlight ?? this.glassHighlight,
    glassShadow: glassShadow ?? this.glassShadow,
    skyTints: skyTints ?? this.skyTints,
    effects: effects ?? this.effects,
  );

  @override
  JariyaTheme lerp(ThemeExtension<JariyaTheme>? other, double t) {
    if (other is! JariyaTheme) return this;
    Color c(Color a, Color b) => Color.lerp(a, b, t)!;
    final near = t < 0.5;
    return JariyaTheme(
      family: near ? family : other.family,
      brightness: near ? brightness : other.brightness,
      bg: c(bg, other.bg),
      ink: c(ink, other.ink),
      soft: c(soft, other.soft),
      muted: c(muted, other.muted),
      accent: c(accent, other.accent),
      buttonFill: c(buttonFill, other.buttonFill),
      buttonInk: c(buttonInk, other.buttonInk),
      ringTrack: c(ringTrack, other.ringTrack),
      glassTop: c(glassTop, other.glassTop),
      glassBottom: c(glassBottom, other.glassBottom),
      glassEdge: c(glassEdge, other.glassEdge),
      glassHighlight: c(glassHighlight, other.glassHighlight),
      glassShadow: BoxShadow.lerpList(glassShadow, other.glassShadow, t) ?? const [],
      skyTints: {for (final b in DayBand.values) b: c(skyTints[b]!, other.skyTints[b]!)},
      effects: near ? effects : other.effects,
    );
  }
}

extension JariyaContext on BuildContext {
  /// The active [JariyaTheme]; asserts when the theme is not installed.
  JariyaTheme get jariya {
    final t = Theme.of(this).extension<JariyaTheme>();
    assert(t != null, 'JariyaTheme extension missing from ThemeData');
    return t!;
  }
}

/// Top-of-Today sky tint for [band] in theme [t].
Color jariyaSkyTint(JariyaTheme t, DayBand band) => t.skyTints[band]!;

/// Caption colour for text drawn over the sky tint. `muted` falls below 4.5:1 on some
/// light tints, so captions there use `soft`.
Color skyCaption(JariyaTheme t) => t.soft;

/// Status and navigation bar style for [t]: transparent status bar with icons that
/// contrast with `bg`, and an Android navigation bar matching `bg`.
SystemUiOverlayStyle jariyaOverlayStyle(JariyaTheme t) {
  final dark = t.brightness == Brightness.dark;
  final icons = dark ? Brightness.light : Brightness.dark;
  return SystemUiOverlayStyle(
    statusBarColor: const Color(0x00000000),
    statusBarIconBrightness: icons,
    // iOS reads the bar's background brightness instead of the icon brightness.
    statusBarBrightness: t.brightness,
    systemNavigationBarColor: t.bg,
    systemNavigationBarDividerColor: t.bg,
    systemNavigationBarIconBrightness: icons,
    systemNavigationBarContrastEnforced: false,
  );
}

TextStyle _sora(JariyaTheme t, double size, {double? height}) => TextStyle(
  fontFamily: NoorFonts.sora,
  fontWeight: FontWeight.w600,
  fontSize: size,
  height: height,
  color: t.ink,
);

TextStyle _inter(double size, FontWeight w, Color color) =>
    TextStyle(fontFamily: NoorFonts.inter, fontWeight: w, fontSize: size, color: color);

/// [off] for an enabled, unselected control; Material's defaults otherwise.
WidgetStateProperty<Color?> _offOnly(Color off) => WidgetStateProperty<Color?>.fromMap({
  WidgetState.selected: null,
  WidgetState.disabled: null,
  WidgetState.any: off,
});

/// Material theme for one palette, with [t] installed as an extension.
ThemeData buildJariyaTheme(JariyaTheme t) {
  final scheme = ColorScheme(
    brightness: t.brightness,
    primary: t.accent,
    onPrimary: t.bg,
    secondary: t.soft,
    onSecondary: t.bg,
    surface: t.bg,
    onSurface: t.ink,
    onSurfaceVariant: t.muted,
    // Control edges (switch, segmented and outlined buttons, fields) need >= 3:1 on bg;
    // the faint glass edge is kept for hairlines and dividers.
    outline: t.muted,
    outlineVariant: t.glassEdge,
    // The off-switch track and similar containers: the opaque glass surface.
    surfaceContainerHighest: t.surface,
    error: t.brightness == Brightness.dark ? const Color(0xFFF28B82) : const Color(0xFFB3261E),
    onError: t.brightness == Brightness.dark ? t.bg : const Color(0xFFFFFFFF),
  );
  final textTheme = TextTheme(
    displaySmall: _sora(t, 36, height: 1.15),
    headlineMedium: _sora(t, 28, height: 1.2),
    headlineSmall: _sora(t, 24, height: 1.25),
    titleLarge: _sora(t, 20, height: 1.3),
    titleMedium: _sora(t, 18, height: 1.3),
    titleSmall: _inter(14, FontWeight.w600, t.ink),
    bodyLarge: _inter(16, FontWeight.w400, t.ink),
    bodyMedium: _inter(15, FontWeight.w400, t.ink),
    bodySmall: _inter(13, FontWeight.w400, t.muted),
    labelLarge: _inter(14, FontWeight.w600, t.ink),
    labelMedium: _inter(12, FontWeight.w500, t.soft),
    labelSmall: _inter(11, FontWeight.w500, t.muted),
  );
  final glassFill = t.surface;
  return ThemeData(
    useMaterial3: true,
    brightness: t.brightness,
    colorScheme: scheme,
    scaffoldBackgroundColor: t.bg,
    canvasColor: t.bg,
    fontFamily: NoorFonts.inter,
    textTheme: textTheme,
    dividerColor: t.glassEdge,
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
        TargetPlatform.macOS: CupertinoPageTransitionsBuilder(),
        TargetPlatform.android: PredictiveBackPageTransitionsBuilder(),
      },
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: t.bg,
      foregroundColor: t.ink,
      elevation: 0,
      scrolledUnderElevation: 0,
      titleTextStyle: _sora(t, 18),
      systemOverlayStyle: jariyaOverlayStyle(t),
    ),
    switchTheme: SwitchThemeData(
      // Off state: muted thumb and edge on the glass surface track, both >= 3:1. Maps
      // (not closures) keep ThemeData equal across rebuilds, so the theme never re-animates.
      thumbColor: _offOnly(t.muted),
      trackColor: _offOnly(t.surface),
      trackOutlineColor: _offOnly(t.muted),
    ),
    cardTheme: CardThemeData(
      color: glassFill,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r20),
        side: BorderSide(color: t.glassEdge),
      ),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: t.buttonFill,
        foregroundColor: t.buttonInk,
        disabledBackgroundColor: t.ringTrack,
        disabledForegroundColor: t.muted,
        minimumSize: const Size(52, 52),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
        shape: const StadiumBorder(),
        textStyle: _inter(16, FontWeight.w600, t.buttonInk),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        backgroundColor: t.glassTop,
        foregroundColor: t.ink,
        minimumSize: const Size(52, 52),
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
        side: BorderSide(color: t.muted),
        shape: const StadiumBorder(),
        textStyle: _inter(16, FontWeight.w600, t.ink),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
      style: TextButton.styleFrom(
        foregroundColor: t.accent,
        minimumSize: const Size(44, 44),
        shape: const StadiumBorder(),
        textStyle: _inter(14, FontWeight.w600, t.accent),
      ),
    ),
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: t.accent,
      linearTrackColor: t.ringTrack,
      circularTrackColor: t.ringTrack,
    ),
    listTileTheme: ListTileThemeData(
      iconColor: t.soft,
      titleTextStyle: _inter(16, FontWeight.w500, t.ink),
      subtitleTextStyle: _inter(13, FontWeight.w400, t.muted),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(NoorRadii.r16)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: t.glassTop,
      side: BorderSide(color: t.glassEdge),
      shape: const StadiumBorder(),
      labelStyle: _inter(13, FontWeight.w500, t.soft),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: glassFill,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r24),
        side: BorderSide(color: t.glassEdge),
      ),
      titleTextStyle: _sora(t, 20),
      contentTextStyle: _inter(15, FontWeight.w400, t.soft),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: t.glassTop,
      labelStyle: _inter(14, FontWeight.w400, t.muted),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: BorderSide(color: t.muted),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: BorderSide(color: t.muted),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(NoorRadii.r16),
        borderSide: BorderSide(color: t.accent),
      ),
    ),
    extensions: [t],
  );
}
