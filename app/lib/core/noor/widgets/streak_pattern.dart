import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';

/// Number of concentric rings drawn for a streak of [days] (0..12).
int streakRings(int days) => days.clamp(0, 12);

/// Geometric streak mark: thin rings, two rotated squares, centre dot.
class StreakPattern extends StatelessWidget {
  const StreakPattern({required this.days, this.size = 72, super.key});

  final int days;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$days-day streak',
    excludeSemantics: true,
    child: SizedBox(
      width: size,
      height: size,
      child: CustomPaint(painter: _StreakPainter(streakRings(days), context.jariya)),
    ),
  );
}

class _StreakPainter extends CustomPainter {
  _StreakPainter(this.rings, this.theme);

  final int rings;
  final JariyaTheme theme;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final maxR = size.shortestSide / 2 - 0.5;
    final ringPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = theme.soft.withValues(alpha: 0.6);
    for (var i = 1; i <= rings; i++) {
      canvas.drawCircle(c, maxR * i / 12, ringPaint);
    }
    final squarePaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = theme.accent;
    final half = maxR * 0.62;
    for (final angle in [0.0, math.pi / 4]) {
      canvas
        ..save()
        ..translate(c.dx, c.dy)
        ..rotate(angle)
        ..drawRect(
          Rect.fromCenter(center: Offset.zero, width: half * 2, height: half * 2),
          squarePaint,
        )
        ..restore();
    }
    canvas.drawCircle(c, math.max(2, maxR * 0.06), Paint()..color = theme.ink);
  }

  @override
  bool shouldRepaint(_StreakPainter old) => old.rings != rings || old.theme != theme;
}
