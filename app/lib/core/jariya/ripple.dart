import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/rendering.dart' show ScrollDirection;
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/haptics.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/motion.dart';

/// Most rings a streak ever draws.
const kMaxRippleRings = 7;

const _dotFraction = 0.09;
const _outerFraction = 0.47;

/// One ring of the mark: [radius] as a fraction of the size, drawn at [opacity].
@immutable
class RippleRing {
  const RippleRing(this.radius, this.opacity);
  final double radius;
  final double opacity;

  @override
  bool operator ==(Object other) =>
      other is RippleRing && other.radius == radius && other.opacity == opacity;
  @override
  int get hashCode => Object.hash(radius, opacity);
}

/// The Ripple mark: a centre dot and thin concentric rings, all in one flat [color]
/// (opacity varies per ring; no gradients, shadows or outlines).
class RipplePainter extends CustomPainter {
  const RipplePainter({
    required this.color,
    required this.rings,
    this.dotScale = 1,
    this.strokeWidth = 1.5,
  });

  final Color color;
  final List<RippleRing> rings;
  final double dotScale;
  final double strokeWidth;

  @override
  void paint(Canvas canvas, Size size) {
    final c = size.center(Offset.zero);
    final s = size.shortestSide;
    final stroke = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    for (final r in rings) {
      if (r.opacity <= 0 || r.radius <= 0) continue;
      canvas.drawCircle(c, r.radius * s, stroke..color = color.withValues(alpha: r.opacity));
    }
    canvas.drawCircle(c, _dotFraction * s * dotScale, Paint()..color = color);
  }

  @override
  bool shouldRepaint(RipplePainter old) =>
      old.color != color ||
      old.dotScale != dotScale ||
      old.strokeWidth != strokeWidth ||
      !_same(old.rings, rings);

  static bool _same(List<RippleRing> a, List<RippleRing> b) {
    if (a.length != b.length) return false;
    for (var i = 0; i < a.length; i++) {
      if (a[i] != b[i]) return false;
    }
    return true;
  }
}

/// Rings for a streak of [days]: inner ring 0.9 opacity fading to 0.3 outward, radii
/// growing linearly to 47% of the size.
List<RippleRing> streakRipples(int days) {
  final n = days.clamp(0, kMaxRippleRings);
  return [
    for (var i = 0; i < n; i++)
      RippleRing(_outerFraction * (i + 1) / n, n == 1 ? 0.9 : 0.9 + (0.3 - 0.9) * i / (n - 1)),
  ];
}

/// A streak as a Ripple: a dot with one ring per day (up to 7). With [celebrate] a new
/// ring spreads from the dot to the edge (spring.gentle) and [Haptics.complete] fires
/// once; the transition false -> true (or first build with true) starts it. Static when
/// motion is off.
class RippleStreak extends StatefulWidget {
  const RippleStreak({required this.days, this.size = 76, this.celebrate = false, super.key});

  final int days;
  final double size;
  final bool celebrate;

  @override
  State<RippleStreak> createState() => _RippleStreakState();
}

class _RippleStreakState extends State<RippleStreak> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController.unbounded(vsync: this, value: 1);

  @override
  void initState() {
    super.initState();
    if (widget.celebrate) _celebrate();
  }

  @override
  void didUpdateWidget(RippleStreak old) {
    super.didUpdateWidget(old);
    if (widget.celebrate && !old.celebrate) _celebrate();
  }

  void _celebrate() {
    Haptics.complete();
    // motionOn needs an inherited lookup, which is not allowed in initState.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !motionOn(context)) return;
      _c.value = 0;
      unawaited(
        _c.animateWith(SpringSimulation(JariyaSprings.gentle, 0, 1, 0)).orCancel.then<void>((_) {
          if (mounted) _c.value = 1; // the spring stops within tolerance of 1
        }, onError: (Object _) {}),
      );
    });
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ink = context.jariya.ink;
    return Semantics(
      label: '${widget.days}-day streak',
      excludeSemantics: true,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final rings = streakRipples(widget.days);
            final t = _c.value.clamp(0.0, 1.0);
            return CustomPaint(
              size: Size.square(widget.size),
              painter: RipplePainter(
                color: ink,
                rings: [
                  ...rings,
                  if (t < 1)
                    RippleRing(_dotFraction + (_outerFraction - _dotFraction) * t, 0.9 * (1 - t)),
                ],
              ),
            );
          },
        ),
      ),
    );
  }
}

/// Inline loading mark: a dot with rings rippling outward, looping. Static when motion is off.
class RippleLoader extends StatefulWidget {
  const RippleLoader({this.size = 40, super.key});
  final double size;

  @override
  State<RippleLoader> createState() => _RippleLoaderState();
}

class _RippleLoaderState extends State<RippleLoader> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1800),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (motionOn(context)) {
      if (!_c.isAnimating) _c.repeat();
    } else {
      _c.stop();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ink = context.jariya.ink;
    final moving = motionOn(context);
    return Semantics(
      label: 'Loading',
      excludeSemantics: true,
      child: RepaintBoundary(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) => CustomPaint(
            size: Size.square(widget.size),
            painter: RipplePainter(
              color: ink,
              rings: moving ? _phased(_c.value) : const [RippleRing(0.3, 0.5)],
            ),
          ),
        ),
      ),
    );
  }
}

List<RippleRing> _phased(double t) => [
  for (var k = 0; k < 3; k++)
    () {
      final p = (t + k / 3) % 1;
      return RippleRing(_dotFraction + (_outerFraction - _dotFraction) * p, 0.9 * (1 - p));
    }(),
];

/// Pull-to-refresh with the Ripple. A wrapper (not a sliver) that listens to scroll
/// notifications, so it works with both iOS bouncing overscroll and Android clamping
/// physics (where it accumulates [OverscrollNotification]s). While pulling, rings appear
/// in proportion to the pull; past [threshold] on release it fires [Haptics.refresh]
/// and calls [onRefresh], rippling until the future completes.
class RippleRefresh extends StatefulWidget {
  const RippleRefresh({
    required this.onRefresh,
    required this.child,
    this.edgeOffset = 0,
    this.threshold = 80,
    super.key,
  });

  final Future<void> Function() onRefresh;
  final Widget child;

  /// Distance from the top at which the mark is shown (below a top bar).
  final double edgeOffset;
  final double threshold;

  @override
  State<RippleRefresh> createState() => _RippleRefreshState();
}

class _RippleRefreshState extends State<RippleRefresh> {
  double _pull = 0;
  bool _refreshing = false;

  void _setPull(double v) {
    final next = v.clamp(0.0, widget.threshold * 1.6);
    if (next != _pull) setState(() => _pull = next);
  }

  /// True only for a drag that began at the top, so one continuous drag that starts
  /// mid-list and runs past the top never refreshes.
  bool _armed = false;

  bool _onScroll(ScrollNotification n) {
    if (n.depth != 0 || n.metrics.axis != Axis.vertical || _refreshing) return false;
    if (n is ScrollStartNotification && n.dragDetails != null) {
      _armed = n.metrics.extentBefore == 0;
    } else if (n is ScrollUpdateNotification) {
      if (n.dragDetails == null) {
        _release(); // finger lifted: trigger now, not after the bounce settles
      } else if (_armed) {
        if (n.metrics.pixels < n.metrics.minScrollExtent) {
          _setPull(n.metrics.minScrollExtent - n.metrics.pixels); // bouncing
        } else if (_pull > 0) {
          _setPull(_pull - (n.scrollDelta ?? 0)); // clamping: dragged back down
        }
      }
    } else if (n is OverscrollNotification) {
      if (n.dragDetails != null && _armed && n.overscroll < 0) _setPull(_pull - n.overscroll);
    } else if (n is UserScrollNotification && n.direction == ScrollDirection.idle ||
        n is ScrollEndNotification) {
      _release();
    }
    return false;
  }

  void _release() {
    final go = _armed && _pull >= widget.threshold;
    _armed = false;
    if (go) {
      unawaited(_start());
    } else {
      _setPull(0);
    }
  }

  Future<void> _start() async {
    Haptics.refresh();
    setState(() {
      _refreshing = true;
      _pull = 0;
    });
    try {
      await widget.onRefresh();
    } on Object catch (e, st) {
      FlutterError.reportError(
        FlutterErrorDetails(exception: e, stack: st, library: 'jariya ripple refresh'),
      );
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = (_pull / widget.threshold).clamp(0.0, 1.0);
    const size = 44.0;
    return Stack(
      children: [
        NotificationListener<ScrollNotification>(onNotification: _onScroll, child: widget.child),
        Positioned(
          top: widget.edgeOffset + 8,
          left: 0,
          right: 0,
          child: IgnorePointer(
            child: Center(
              child: _refreshing
                  ? const RippleLoader(size: size)
                  : p == 0
                  ? const SizedBox(height: size)
                  : CustomPaint(
                      key: const ValueKey('ripple-pull'),
                      size: const Size.square(size),
                      painter: RipplePainter(
                        color: context.jariya.ink,
                        dotScale: p,
                        rings: [
                          for (var k = 0; k < 3; k++)
                            RippleRing(
                              _outerFraction * (k + 1) / 3 * math.min(1, p * 1.2),
                              0.9 * (1 - k * 0.3) * ((p * 3 - k).clamp(0.0, 1.0)),
                            ),
                        ],
                      ),
                    ),
            ),
          ),
        ),
      ],
    );
  }
}
