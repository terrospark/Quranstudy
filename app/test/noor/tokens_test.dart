import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/noor/noor_theme.dart';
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
    const pairs = <(Color, Color)>[
      (NoorColors.white, NoorColors.charcoal),
      (NoorColors.white, NoorColors.surface),
      (NoorColors.silver, NoorColors.surface),
      (NoorColors.grey, NoorColors.charcoal),
      (NoorColors.grey, NoorColors.surface),
      (NoorColors.charcoal, NoorColors.white),
      (NoorColors.charcoal, NoorColors.sky),
    ];
    for (final (fg, bg) in pairs) {
      expect(contrastRatio(fg, bg), greaterThanOrEqualTo(4.5), reason: '$fg on $bg');
    }
  });

  test('noorTheme is dark with Sora headings and Inter body', () {
    final t = noorTheme();
    expect(t.brightness, Brightness.dark);
    expect(t.scaffoldBackgroundColor, NoorColors.charcoal);
    expect(t.textTheme.headlineSmall!.fontFamily, 'Sora');
    expect(t.textTheme.bodyMedium!.fontFamily, 'Inter');
    expect(t.extension<NoorTheme>(), isNotNull);
  });

  test('token values', () {
    expect(NoorColors.charcoal, const Color(0xFF121212));
    expect(NoorRadii.r32, 32);
    expect(NoorMotion.highlight, const Duration(milliseconds: 600));
  });
}
