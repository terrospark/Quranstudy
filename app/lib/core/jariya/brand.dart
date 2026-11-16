import 'dart:math' as math;
import 'dart:ui' show PathMetric;

import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';

// Geometry of assets/brand/jeem-nastaliq.svg (viewBox 0 0 200 200). The three
// elements live in a group with translate(27.95 130.74) scale(0.7944).
const _glyphData =
    'M71.0 74.60000000000001Q50.0 74.60000000000001 34.9 66.0Q19.8 57.400000000000006 11.700000000000001 42.1Q3.6 26.8 3.6 7.0Q3.6 -13.600000000000001 9.4 -30.6Q15.200000000000001 -47.6 26.0 -62.400000000000006Q36.6 -77.4 51.900000000000006 -90.7Q67.2 -104.0 86.0 -116.80000000000001Q84.2 -117.4 80.2 -117.9Q76.2 -118.4 71.2 -118.7Q66.2 -119.0 61.900000000000006 -119.2Q57.6 -119.4 55.2 -119.4Q44.800000000000004 -119.4 39.7 -117.4Q34.6 -115.4 31.200000000000003 -108.4L24.6 -110.4Q28.0 -120.80000000000001 32.3 -128.60000000000002Q36.6 -136.4 41.800000000000004 -141.6Q47.0 -146.8 55.5 -149.4Q64.0 -152.0 75.8 -152.0Q81.80000000000001 -152.0 88.70000000000002 -151.3Q95.60000000000001 -150.6 102.70000000000002 -149.4Q109.80000000000001 -148.20000000000002 116.20000000000002 -146.70000000000002Q122.60000000000001 -145.20000000000002 127.4 -143.8L127.80000000000001 -141.0Q123.4 -132.4 116.60000000000001 -125.30000000000001Q109.80000000000001 -118.2 100.60000000000001 -112.60000000000001Q91.4 -107.0 82.7 -100.80000000000001Q74.0 -94.60000000000001 65.8 -87.80000000000001Q55.0 -79.0 46.5 -68.2Q38.0 -57.400000000000006 33.1 -45.300000000000004Q28.200000000000003 -33.2 28.200000000000003 -20.0Q28.200000000000003 -7.4 33.1 1.6000000000000005Q38.0 10.600000000000001 46.3 16.400000000000002Q54.6 22.200000000000003 65.0 25.0Q75.4 27.8 86.60000000000001 27.8Q116.4 27.8 137.5 13.4Q158.60000000000002 -1.0 171.20000000000002 -27.0L177.8 -24.8Q168.20000000000002 0.0 156.4 18.6Q144.6 37.2 131.1 49.7Q117.60000000000001 62.2 102.5 68.4Q87.4 74.60000000000001 71.0 74.60000000000001Z';
const _viewBox = 200.0;
const _groupDx = 27.95;
const _groupDy = 130.74;
const _groupScale = 0.7944;
const _dotCenter = Offset(90.40, -43.90);
const _dotRadius = 18.72;
const _ringFrom = Offset(99.85, -8.65);
const _ringTo = Offset(99.85, -79.15);
const _ringRadius = 36.49;
const _ringStroke = 9.36;

/// Parses absolute M, L, Q and Z commands (all the logo outline uses).
Path parseSvgPath(String d) {
  final path = Path();
  final tokens = RegExp(r'[MLQZ]|-?\d*\.?\d+(?:[eE][-+]?\d+)?').allMatches(d).map((m) => m[0]!);
  final it = tokens.toList();
  var i = 0;
  double num_() => double.parse(it[i++]);
  String? cmd;
  while (i < it.length) {
    final t = it[i];
    if (RegExp('[MLQZ]').hasMatch(t)) {
      cmd = t;
      i++;
      if (cmd == 'Z') path.close();
      continue;
    }
    switch (cmd) {
      case 'M':
        path.moveTo(num_(), num_());
        cmd = 'L'; // extra pairs after M are implicit lineTos
      case 'L':
        path.lineTo(num_(), num_());
      case 'Q':
        path.quadraticBezierTo(num_(), num_(), num_(), num_());
      default:
        throw FormatException('Unsupported path data near "$t"');
    }
  }
  return path;
}

// Parsed once; painters run every frame of the intro and must not re-parse.
final Path _glyph = parseSvgPath(_glyphData);
final Path _ring = Path()
  ..moveTo(_ringFrom.dx, _ringFrom.dy)
  ..arcToPoint(_ringTo, radius: const Radius.circular(_ringRadius), largeArc: true);
final List<PathMetric> _glyphMetrics = _glyph.computeMetrics().toList();
final List<PathMetric> _ringMetrics = _ring.computeMetrics().toList();

/// The ج outline in group coordinates. Shared and cached: do not mutate it.
Path jeemGlyphPath() => _glyph;

/// The Ripple ring arc in group coordinates. Shared and cached: do not mutate it.
Path jeemRingPath() => _ring;

void _applyGroup(Canvas canvas, Size size) {
  final s = math.min(size.width, size.height) / _viewBox;
  canvas
    ..translate((size.width - _viewBox * s) / 2, (size.height - _viewBox * s) / 2)
    ..scale(s)
    ..translate(_groupDx, _groupDy)
    ..scale(_groupScale);
}

/// The Jariya ج mark in one flat colour (no gradients, shadows or outlines).
class JeemMark extends StatelessWidget {
  const JeemMark({super.key, this.size = 28, this.color});

  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Jariya',
    image: true,
    child: CustomPaint(
      size: Size.square(size),
      painter: JeemMarkPainter(color ?? context.jariya.ink),
    ),
  );
}

class JeemMarkPainter extends CustomPainter {
  JeemMarkPainter(this.color);

  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.save();
    _applyGroup(canvas, size);
    final fill = Paint()..color = color;
    canvas
      ..drawPath(jeemGlyphPath(), fill)
      ..drawCircle(_dotCenter, _dotRadius, fill)
      ..drawPath(
        jeemRingPath(),
        Paint()
          ..color = color
          ..style = PaintingStyle.stroke
          ..strokeWidth = _ringStroke
          ..strokeCap = StrokeCap.round,
      )
      ..restore();
  }

  @override
  bool shouldRepaint(JeemMarkPainter old) => old.color != color;
}

/// Opening animation: the ج is drawn in (900 ms), its dot pulses once (300 ms),
/// then the mark fades out (250 ms) and [onDone] fires. With reduced motion the
/// opening is skipped: [onDone] fires on the next frame.
class JeemIntro extends StatefulWidget {
  const JeemIntro({required this.onDone, super.key, this.size = 140});

  final VoidCallback onDone;
  final double size;

  @override
  State<JeemIntro> createState() => _JeemIntroState();
}

class _JeemIntroState extends State<JeemIntro> with SingleTickerProviderStateMixin {
  static const _draw = 900;
  static const _fillStart = 600;
  static const _fillLength = 300;
  static const _pulse = 300;
  static const _fade = 250;
  static const int _total = _draw + _pulse + _fade;

  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: _total),
  );
  var _started = false;
  var _called = false;

  void _done() {
    if (_called || !mounted) return;
    _called = true;
    widget.onDone();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (motionOn(context)) {
      _c.addStatusListener((s) {
        if (s == AnimationStatus.completed) _done();
      });
      _c.forward();
    } else {
      WidgetsBinding.instance.addPostFrameCallback((_) => _done());
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final motion = motionOn(context);
    return ColoredBox(
      color: t.bg,
      child: Center(
        child: motion
            ? AnimatedBuilder(
                animation: _c,
                builder: (_, _) {
                  final ms = _c.value * _total;
                  return CustomPaint(
                    size: Size.square(widget.size),
                    painter: _IntroPainter(
                      color: t.ink,
                      draw: Curves.easeInOut.transform((ms / _draw).clamp(0.0, 1.0)),
                      fill: ((ms - _fillStart) / _fillLength).clamp(0.0, 1.0),
                      pulse: ((ms - _draw) / _pulse).clamp(0.0, 1.0),
                      opacity: 1 - ((ms - _draw - _pulse) / _fade).clamp(0.0, 1.0),
                    ),
                  );
                },
              )
            : JeemMark(size: widget.size),
      ),
    );
  }
}

class _IntroPainter extends CustomPainter {
  _IntroPainter({
    required this.color,
    required this.draw,
    required this.fill,
    required this.pulse,
    required this.opacity,
  });

  final Color color;
  final double draw;
  final double fill;
  final double pulse;
  final double opacity;

  static Path _partial(List<PathMetric> metrics, double t) {
    final out = Path();
    for (final m in metrics) {
      out.addPath(m.extractPath(0, m.length * t), Offset.zero);
    }
    return out;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final c = color.withValues(alpha: opacity);
    canvas.save();
    _applyGroup(canvas, size);
    final stroke = Paint()
      ..color = c
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    // Outline progressively stroked, then the fill fades in over it.
    canvas.drawPath(_partial(_glyphMetrics, draw), stroke..strokeWidth = 3);
    if (fill > 0) {
      canvas.drawPath(jeemGlyphPath(), Paint()..color = color.withValues(alpha: opacity * fill));
    }
    // The ring draws in together with the glyph.
    canvas.drawPath(_partial(_ringMetrics, draw), stroke..strokeWidth = _ringStroke);
    if (fill > 0) {
      final scale = 1 + 0.25 * math.sin(pulse * math.pi);
      canvas
        ..save()
        ..translate(_dotCenter.dx, _dotCenter.dy)
        ..scale(scale)
        ..drawCircle(
          Offset.zero,
          _dotRadius,
          Paint()..color = color.withValues(alpha: opacity * fill),
        )
        ..restore();
    }
    canvas.restore();
  }

  @override
  bool shouldRepaint(_IntroPainter o) =>
      o.color != color ||
      o.draw != draw ||
      o.fill != fill ||
      o.pulse != pulse ||
      o.opacity != opacity;
}
