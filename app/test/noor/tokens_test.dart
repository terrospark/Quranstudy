import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/noor/tokens.dart';

double _lin(double c) => c <= 0.03928 ? c / 12.92 : math.pow((c + 0.055) / 1.055, 2.4).toDouble();

double _lum(Color c) => 0.2126 * _lin(c.r) + 0.7152 * _lin(c.g) + 0.0722 * _lin(c.b);

double contrastRatio(Color a, Color b) {
  final la = _lum(a);
  final lb = _lum(b);
  return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
}

void main() {
  test('required text pairs meet 4.5:1', () {
    for (final family in JariyaFamily.values) {
      for (final b in Brightness.values) {
        final t = jariyaPalette(family, b);
        final pairs = <(Color, Color)>[
          (t.ink, t.bg),
          (t.ink, t.surface),
          (t.soft, t.surface),
          (t.muted, t.bg),
          (t.muted, t.surface),
          (t.buttonInk, t.buttonFill),
        ];
        for (final (fg, bg) in pairs) {
          expect(
            contrastRatio(fg, bg),
            greaterThanOrEqualTo(4.5),
            reason: '${family.name} ${b.name}: $fg on $bg',
          );
        }
      }
    }
  });

  test('the Noor dark theme has Sora headings and Inter body', () {
    final p = jariyaPalette(JariyaFamily.noor, Brightness.dark);
    final t = buildJariyaTheme(p);
    expect(t.brightness, Brightness.dark);
    expect(t.scaffoldBackgroundColor, p.bg);
    expect(t.textTheme.headlineSmall!.fontFamily, 'Sora');
    expect(t.textTheme.bodyMedium!.fontFamily, 'Inter');
    expect(t.extension<JariyaTheme>(), isNotNull);
  });

  test('token values', () {
    expect(NoorRadii.r32, 32);
    expect(NoorMotion.highlight, const Duration(milliseconds: 600));
  });
}
