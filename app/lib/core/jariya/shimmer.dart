import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';

/// A glass-coloured block with a moving highlight (static under reduced motion).
class ShimmerPlaceholder extends StatefulWidget {
  const ShimmerPlaceholder({this.width, this.height = 16, this.radius, super.key});

  final double? width;
  final double height;
  final BorderRadius? radius;

  @override
  State<ShimmerPlaceholder> createState() => _ShimmerPlaceholderState();
}

class _ShimmerPlaceholderState extends State<ShimmerPlaceholder>
    with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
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
    final t = context.jariya;
    final radius = widget.radius ?? BorderRadius.circular(10);
    final base = t.ink.withValues(alpha: 0.08);
    final highlight = t.ink.withValues(alpha: 0.14);
    final moving = motionOn(context);
    return Semantics(
      label: 'Loading',
      child: SizedBox(
        width: widget.width,
        height: widget.height,
        child: AnimatedBuilder(
          animation: _c,
          builder: (_, _) {
            final x = -1.0 + 3.0 * _c.value;
            return DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: radius,
                border: Border.all(color: t.glassEdge),
                gradient: moving
                    ? LinearGradient(
                        begin: Alignment(x - 1, 0),
                        end: Alignment(x + 1, 0),
                        colors: [base, highlight, base],
                      )
                    : null,
                color: moving ? null : base,
              ),
            );
          },
        ),
      ),
    );
  }
}

/// A column of list-row shaped placeholders.
class ShimmerList extends StatelessWidget {
  const ShimmerList({this.count = 4, super.key});

  final int count;

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      physics: const NeverScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      itemCount: count,
      separatorBuilder: (_, _) => const SizedBox(height: 12),
      itemBuilder: (_, _) =>
          const ShimmerPlaceholder(height: 64, radius: BorderRadius.all(Radius.circular(16))),
    );
  }
}
