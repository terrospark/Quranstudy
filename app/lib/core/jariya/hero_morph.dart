import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/motion.dart';

/// A [Hero] whose flight morphs the border radius with the gentle spring.
/// Without motion it renders [child] alone so the route uses the fade.
class HeroMorph extends StatelessWidget {
  const HeroMorph({required this.tag, required this.child, super.key});

  final Object tag;
  final Widget child;

  static const Curve _curve = _SpringCurve(JariyaSprings.gentle);

  @override
  Widget build(BuildContext context) {
    if (!motionOn(context)) return child;
    return Hero(
      tag: tag,
      createRectTween: (a, b) => MaterialRectArcTween(begin: a, end: b),
      flightShuttleBuilder: (ctx, animation, direction, from, to) {
        final curved = CurvedAnimation(parent: animation, curve: _curve);
        final dest = direction == HeroFlightDirection.push ? to : from;
        return AnimatedBuilder(
          animation: curved,
          builder: (_, _) {
            final r = BorderRadius.lerp(
              BorderRadius.circular(20),
              BorderRadius.zero,
              direction == HeroFlightDirection.push ? curved.value : 1 - curved.value,
            )!;
            return Material(
              type: MaterialType.transparency,
              child: ClipRRect(borderRadius: r, child: dest.widget),
            );
          },
        );
      },
      child: child,
    );
  }
}

class _SpringCurve extends Curve {
  const _SpringCurve(this.spring);
  final SpringDescription spring;

  @override
  double transformInternal(double t) {
    final sim = SpringSimulation(spring, 0, 1, 0);
    return sim.x(t * 0.8).clamp(0.0, 1.0);
  }
}
