import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Circular progress with a centred label.
class ProgressRing extends StatelessWidget {
  const ProgressRing({
    required this.value,
    required this.label,
    this.size = 64,
    this.color,
    super.key,
  });

  final double value;
  final String label;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$label done',
    excludeSemantics: true,
    child: SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _RingPainter(
          value.clamp(0, 1),
          color ?? context.jariya.ink,
          context.jariya.glassEdge,
        ),
        child: Center(
          child: Text(
            label,
            style: TextStyle(
              fontFamily: NoorFonts.inter,
              fontWeight: FontWeight.w600,
              fontSize: size * 0.22,
              color: context.jariya.ink,
            ),
          ),
        ),
      ),
    ),
  );
}

class _RingPainter extends CustomPainter {
  _RingPainter(this.value, this.color, this.track);

  final double value;
  final Color color;
  final Color track;

  @override
  void paint(Canvas canvas, Size size) {
    const stroke = 4.0;
    final rect = Offset.zero & size;
    final arc = rect.deflate(stroke / 2);
    canvas.drawArc(
      arc,
      0,
      math.pi * 2,
      false,
      Paint()
        ..style = PaintingStyle.stroke
        ..strokeWidth = stroke
        ..color = track,
    );
    if (value > 0) {
      canvas.drawArc(
        arc,
        -math.pi / 2,
        math.pi * 2 * value,
        false,
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeCap = StrokeCap.round
          ..strokeWidth = stroke
          ..color = color,
      );
    }
  }

  @override
  bool shouldRepaint(_RingPainter old) =>
      old.value != value || old.color != color || old.track != track;
}
