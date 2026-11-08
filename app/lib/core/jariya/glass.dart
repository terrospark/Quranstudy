import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/noor/effects.dart';

/// Motion (springs, sheens) is allowed unless the platform asks for reduced motion.
bool motionOn(BuildContext context) => !MediaQuery.disableAnimationsOf(context);

/// Glass (blur, gradients) is on unless reduced motion, high contrast, the
/// "Reduce glass effects" setting, or the low-end device decision turns it off.
bool glassOn(BuildContext context, WidgetRef ref) =>
    motionOn(context) &&
    !MediaQuery.highContrastOf(context) &&
    !ref.watch(themeSettingsProvider.select((s) => s.reduceGlass)) &&
    ref.watch(effectsEnabledProvider);

enum GlassStrength {
  bar(20, 1.6),
  card(22, 1),
  sheet(30, 1);

  GlassStrength(this.blur, this.saturation);
  final double blur;
  final double saturation;
}

ui.ImageFilter _filter(GlassStrength s) {
  final blur = ui.ImageFilter.blur(sigmaX: s.blur, sigmaY: s.blur);
  if (s.saturation == 1) return blur;
  final v = s.saturation;
  const r = 0.2126;
  const g = 0.7152;
  const b = 0.0722;
  final matrix = <double>[
    r * (1 - v) + v, g * (1 - v), b * (1 - v), 0, 0, //
    r * (1 - v), g * (1 - v) + v, b * (1 - v), 0, 0,
    r * (1 - v), g * (1 - v), b * (1 - v) + v, 0, 0,
    0, 0, 0, 1, 0,
  ];
  return ui.ImageFilter.compose(outer: blur, inner: ColorFilter.matrix(matrix));
}

/// A frosted-glass panel that falls back to a solid [JariyaTheme.glassTop] fill.
class GlassSurface extends ConsumerStatefulWidget {
  const GlassSurface({
    required this.child,
    this.strength = GlassStrength.card,
    this.radius,
    this.padding,
    this.sheen = false,
    super.key,
  });

  final Widget child;
  final GlassStrength strength;
  final BorderRadius? radius;
  final EdgeInsets? padding;
  final bool sheen;

  @override
  ConsumerState<GlassSurface> createState() => _GlassSurfaceState();
}

class _GlassSurfaceState extends ConsumerState<GlassSurface> with SingleTickerProviderStateMixin {
  late final AnimationController _sheen = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 6),
  );

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncSheen();
  }

  @override
  void didUpdateWidget(GlassSurface old) {
    super.didUpdateWidget(old);
    _syncSheen();
  }

  void _syncSheen() {
    final run = widget.sheen && motionOn(context);
    if (run && !_sheen.isAnimating) {
      _sheen.repeat();
    } else if (!run && _sheen.isAnimating) {
      _sheen.stop();
    }
  }

  @override
  void dispose() {
    _sheen.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final glass = glassOn(context, ref);
    final radius = widget.radius ?? BorderRadius.circular(20);
    final decoration = BoxDecoration(
      borderRadius: radius,
      color: glass ? null : t.glassTop.withValues(alpha: 1),
      gradient: glass
          ? LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [t.glassTop, t.glassBottom],
            )
          : null,
      border: Border.all(color: t.glassEdge),
      boxShadow: t.glassShadow,
    );

    Widget content = Padding(padding: widget.padding ?? EdgeInsets.zero, child: widget.child);
    if (widget.sheen && motionOn(context)) {
      content = Stack(
        children: [
          content,
          Positioned.fill(
            child: IgnorePointer(
              child: AnimatedBuilder(
                animation: _sheen,
                builder: (_, _) => CustomPaint(painter: _SheenPainter(_sheen.value)),
              ),
            ),
          ),
        ],
      );
    }

    // Shadow stays outside the clip; the fill (and blur, when on) is clipped to the radius.
    final panel = DecoratedBox(
      decoration: decoration.copyWith(boxShadow: const []),
      child: content,
    );
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: t.glassShadow),
      child: ClipRRect(
        borderRadius: radius,
        child: glass ? BackdropFilter(filter: _filter(widget.strength), child: panel) : panel,
      ),
    );
  }
}

/// A diagonal white 10% band sweeping left to right; clipped by the parent.
class _SheenPainter extends CustomPainter {
  _SheenPainter(this.t);
  final double t;

  @override
  void paint(Canvas canvas, Size size) {
    final band = size.width * 0.35;
    final x = -band + (size.width + 2 * band) * t;
    final rect = Rect.fromLTWH(x - band / 2, 0, band, size.height);
    final paint = Paint()
      ..shader = LinearGradient(
        colors: [
          const Color(0x00FFFFFF),
          Colors.white.withValues(alpha: 0.10),
          const Color(0x00FFFFFF),
        ],
      ).createShader(rect);
    canvas
      ..save()
      ..clipRect(Offset.zero & size)
      ..translate(x, size.height / 2)
      ..transform(Matrix4.skewX(-0.35).storage)
      ..translate(-x, -size.height / 2)
      ..drawRect(rect, paint)
      ..restore();
  }

  @override
  bool shouldRepaint(_SheenPainter old) => old.t != t;
}
