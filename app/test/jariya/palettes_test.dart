import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/noor/time_of_day.dart';

double _lum(Color c) {
  double ch(double v) => v <= 0.03928 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
  return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
}

double contrast(Color a, Color b) {
  final la = _lum(a);
  final lb = _lum(b);
  final hi = math.max(la, lb);
  final lo = math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

void main() {
  for (final family in JariyaFamily.values) {
    for (final brightness in Brightness.values) {
      final p = jariyaPalette(family, brightness);
      final glass = Color.alphaBlend(p.glassTop, p.bg);
      group('${family.name} ${brightness.name}', () {
        for (final entry in {
          'ink': p.ink,
          'soft': p.soft,
          'muted': p.muted,
          'accent': p.accent,
        }.entries) {
          test('${entry.key} contrast on bg', () {
            expect(contrast(entry.value, p.bg), greaterThanOrEqualTo(4.5));
          });
          test('${entry.key} contrast on glass', () {
            expect(contrast(entry.value, glass), greaterThanOrEqualTo(4.5));
          });
        }
        test('button text on fill', () {
          expect(contrast(p.buttonInk, p.buttonFill), greaterThanOrEqualTo(4.5));
        });
        test('outline (control edges) contrast on bg >= 3:1; outlineVariant is the hairline', () {
          final scheme = buildJariyaTheme(p).colorScheme;
          expect(contrast(scheme.outline, p.bg), greaterThanOrEqualTo(3));
          expect(scheme.outlineVariant, p.glassEdge);
        });
        test('outlined button and text field edges contrast on bg >= 3:1', () {
          final theme = buildJariyaTheme(p);
          final side = theme.outlinedButtonTheme.style!.side!.resolve({})!;
          expect(contrast(Color.alphaBlend(side.color, p.bg), p.bg), greaterThanOrEqualTo(3));
          final field = theme.inputDecorationTheme.enabledBorder!.borderSide.color;
          expect(contrast(Color.alphaBlend(field, p.bg), p.bg), greaterThanOrEqualTo(3));
        });
        test('switch off-state thumb stands out from its track and bg (>= 3:1)', () {
          final theme = buildJariyaTheme(p);
          final sw = theme.switchTheme;
          const off = <WidgetState>{};
          final thumb = sw.thumbColor!.resolve(off)!;
          final track = Color.alphaBlend(sw.trackColor!.resolve(off)!, p.bg);
          final edge = sw.trackOutlineColor!.resolve(off)!;
          expect(contrast(thumb, track), greaterThanOrEqualTo(3));
          expect(contrast(thumb, p.bg), greaterThanOrEqualTo(3));
          expect(contrast(Color.alphaBlend(edge, p.bg), p.bg), greaterThanOrEqualTo(3));
          expect(theme.colorScheme.surfaceContainerHighest, track);
        });
        for (final band in DayBand.values) {
          test('text used on the ${band.name} sky (ink, soft) >= 4.5:1', () {
            final sky = p.skyTints[band]!;
            expect(contrast(p.ink, sky), greaterThanOrEqualTo(4.5));
            expect(contrast(p.soft, sky), greaterThanOrEqualTo(4.5));
            expect(contrast(skyCaption(p), sky), greaterThanOrEqualTo(4.5));
          });
        }
        test('has all four sky tints', () {
          expect(p.skyTints.keys, unorderedEquals(DayBand.values));
        });
      });
    }
  }

  test('spot values', () {
    expect(jariyaPalette(JariyaFamily.noor, Brightness.dark).bg, const Color(0xFF0A0C10));
    expect(jariyaPalette(JariyaFamily.nightGold, Brightness.light).accent, const Color(0xFF845A0A));
    expect(
      jariyaPalette(JariyaFamily.noor, Brightness.light).skyTints[DayBand.maghrib],
      const Color(0xFFF6DCC4),
    );
    final p = jariyaPalette(JariyaFamily.noor, Brightness.light);
    expect(jariyaSkyTint(p, DayBand.maghrib), const Color(0xFFF6DCC4));
  });

  test('buildJariyaTheme is value-equal across builds (MaterialApp never re-animates it)', () {
    for (final f in JariyaFamily.values) {
      for (final b in Brightness.values) {
        expect(buildJariyaTheme(jariyaPalette(f, b)), buildJariyaTheme(jariyaPalette(f, b)));
      }
    }
  });

  test('buildJariyaTheme carries the palette', () {
    final p = jariyaPalette(JariyaFamily.nightGold, Brightness.dark);
    final theme = buildJariyaTheme(p);
    expect(theme.extension<JariyaTheme>(), p);
    expect(theme.brightness, p.brightness);
    expect(theme.scaffoldBackgroundColor, p.bg);
  });
}
