import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/time_of_day.dart';

/// Returns the palette for one of the four theme variants.
JariyaTheme jariyaPalette(JariyaFamily family, Brightness brightness) {
  final dark = brightness == Brightness.dark;
  return switch (family) {
    JariyaFamily.noor => dark ? _noorDark : _noorLight,
    JariyaFamily.nightGold => dark ? _goldDark : _goldLight,
  };
}

const _darkGlassTop = Color(0x1FFFFFFF); // white 12%
const _darkGlassBottom = Color(0x08FFFFFF); // white 3%
const _darkGlassEdge = Color(0x24FFFFFF); // white 14%
const _darkHighlight = Color(0x24FFFFFF); // white 14%
const _lightGlassTop = Color(0xF2FFFFFF); // white 95%
const _lightGlassBottom = Color(0xA8FFFFFF); // white 66%

List<BoxShadow> _lightShadow(Color ink) => [
  BoxShadow(
    color: ink.withValues(alpha: 0.10),
    blurRadius: 26,
    offset: const Offset(0, 8),
  ),
];

const _noorDark = JariyaTheme(
  family: JariyaFamily.noor,
  brightness: Brightness.dark,
  bg: Color(0xFF0A0C10),
  ink: Color(0xFFF3F5F8),
  soft: Color(0xFFC9D0D9),
  muted: Color(0xFF9AA3AF),
  accent: Color(0xFF9CC3FF),
  buttonFill: Color(0xFFF3F5F8),
  buttonInk: Color(0xFF0A0C10),
  ringTrack: Color(0x1FFFFFFF), // white 12%
  glassTop: _darkGlassTop,
  glassBottom: _darkGlassBottom,
  glassEdge: _darkGlassEdge,
  glassHighlight: _darkHighlight,
  glassShadow: <BoxShadow>[],
  skyTints: {
    DayBand.fajr: Color(0xFF1C3550),
    DayBand.midday: Color(0xFF2A2C33),
    DayBand.maghrib: Color(0xFF3A2A1E),
    DayBand.night: Color(0xFF191C3A),
  },
);

final _noorLight = JariyaTheme(
  family: JariyaFamily.noor,
  brightness: Brightness.light,
  bg: const Color(0xFFF4F6F9),
  ink: const Color(0xFF0D1117),
  soft: const Color(0xFF3A4350),
  muted: const Color(0xFF5B6573),
  accent: const Color(0xFF2F6BD8),
  buttonFill: const Color(0xFF0D1117),
  buttonInk: const Color(0xFFF4F6F9),
  ringTrack: const Color(0x140D1117), // ink 8%
  glassTop: _lightGlassTop,
  glassBottom: _lightGlassBottom,
  glassEdge: const Color(0x120D1117), // ink 7%
  glassHighlight: const Color(0xFFFFFFFF),
  glassShadow: _lightShadow(const Color(0xFF0D1117)),
  skyTints: const {
    DayBand.fajr: Color(0xFFD3E4FA),
    DayBand.midday: Color(0xFFECEDEF),
    DayBand.maghrib: Color(0xFFF6DCC4),
    DayBand.night: Color(0xFFD9DCF2),
  },
);

const _goldDark = JariyaTheme(
  family: JariyaFamily.nightGold,
  brightness: Brightness.dark,
  bg: Color(0xFF0B1020),
  ink: Color(0xFFF4EFE6),
  soft: Color(0xFFD6CFC2),
  muted: Color(0xFFA49C8D),
  accent: Color(0xFFE3BE74),
  buttonFill: Color(0xFFE3BE74),
  buttonInk: Color(0xFF1A1405),
  ringTrack: Color(0x1AFFFFFF), // white 10%
  glassTop: _darkGlassTop,
  glassBottom: _darkGlassBottom,
  glassEdge: Color(0x33E3BE74),
  glassHighlight: _darkHighlight,
  glassShadow: <BoxShadow>[],
  skyTints: {
    DayBand.fajr: Color(0xFF22305A),
    DayBand.midday: Color(0xFF2B2A33),
    DayBand.maghrib: Color(0xFF4A321A),
    DayBand.night: Color(0xFF171C3F),
  },
);

final _goldLight = JariyaTheme(
  family: JariyaFamily.nightGold,
  brightness: Brightness.light,
  bg: const Color(0xFFF7F1E6),
  ink: const Color(0xFF1B1A17),
  soft: const Color(0xFF3F3A31),
  muted: const Color(0xFF6D6455),
  accent: const Color(0xFF845A0A),
  buttonFill: const Color(0xFF1B1A17),
  buttonInk: const Color(0xFFF7F1E6),
  ringTrack: const Color(0x141B1A17), // ink 8%
  glassTop: _lightGlassTop,
  glassBottom: _lightGlassBottom,
  glassEdge: const Color(0x121B1A17), // ink 7%
  glassHighlight: const Color(0xFFFFFFFF),
  glassShadow: _lightShadow(const Color(0xFF1B1A17)),
  skyTints: const {
    DayBand.fajr: Color(0xFFF3DDB3),
    DayBand.midday: Color(0xFFEFE9DD),
    DayBand.maghrib: Color(0xFFF2D2B0),
    DayBand.night: Color(0xFFDED9EC),
  },
);
