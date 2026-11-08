import 'dart:math' as math;
import 'dart:ui';

import 'package:jariya/features/hifz/domain/hifz_models.dart';

/// How a surah shows in the Quran sky.
enum StarState { none, learning, memorized }

/// Memorized when every ayah is memorized, learning when any ayah is in progress.
StarState starStateFor(ProgressCount? c, int versesCount) {
  if (c == null) return StarState.none;
  if (versesCount > 0 && c.memorized == versesCount) return StarState.memorized;
  if (c.learning + c.memorized > 0) return StarState.learning;
  return StarState.none;
}

/// Star counts per ring, outermost first (sums to 114 surahs).
const skyRingSizes = [36, 30, 24, 16, 8];
const _ringRadii = [0.46, 0.37, 0.28, 0.19, 0.10];

/// One point per surah (index 0 = surah 1) on concentric rings, outer to inner.
/// Surah 1 is at the top of the outer ring; each ring runs clockwise.
List<Offset> skyPositions(Size size) {
  final centre = Offset(size.width / 2, size.height / 2);
  final side = size.shortestSide;
  final points = <Offset>[];
  for (var r = 0; r < skyRingSizes.length; r++) {
    final n = skyRingSizes[r];
    final radius = _ringRadii[r] * side;
    for (var i = 0; i < n; i++) {
      final angle = -math.pi / 2 + 2 * math.pi * i / n;
      points.add(centre + Offset(math.cos(angle), math.sin(angle)) * radius);
    }
  }
  return points;
}

/// Index of the star nearest to [tap] within [hitRadius], or null.
int? starAt(Offset tap, List<Offset> stars, {double hitRadius = 22}) {
  int? best;
  var bestDistance = hitRadius;
  for (var i = 0; i < stars.length; i++) {
    final d = (stars[i] - tap).distance;
    if (d <= bestDistance) {
      bestDistance = d;
      best = i;
    }
  }
  return best;
}
