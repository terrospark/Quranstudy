import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/noor/effects.dart';

/// Motion (springs, sheens) is allowed unless the platform asks for reduced motion.
bool motionOn(BuildContext context) => !MediaQuery.disableAnimationsOf(context);

/// Glass and glow effects (blur, gradients, glows, sheen, highlight fades) are on.
///
/// Reads [JariyaTheme.effects], the single source of truth that [JariyaEffectsGate]
/// sets from reduced motion, high contrast, Reduce glass and the low-end decision.
bool glassOn(BuildContext context) => context.jariya.effects;

/// Turns [JariyaTheme.effects] off below it when the platform reports reduced motion
/// or high contrast, the user turned on "Reduce glass effects", or the low-end
/// frame-time check tripped. The app installs it in `MaterialApp.builder`.
class JariyaEffectsGate extends ConsumerWidget {
  const JariyaEffectsGate({required this.child, super.key});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final theme = Theme.of(context);
    final t = theme.extension<JariyaTheme>()!;
    final on =
        motionOn(context) &&
        !MediaQuery.highContrastOf(context) &&
        !ref.watch(themeSettingsProvider.select((s) => s.reduceGlass)) &&
        ref.watch(effectsEnabledProvider);
    // Always wrapped, so toggling effects never changes the tree shape above [child].
    return Theme(
      data: t.effects == on ? theme : theme.copyWith(extensions: [t.copyWith(effects: on)]),
      child: child,
    );
  }
}

/// Whether glass may use a live backdrop blur. Off on the web, where re-blurring
/// the page behind every bar, card and sheet on each frame makes mobile Safari
/// stutter; glass there keeps its look with a near-opaque frosted fill instead.
/// Tests may override it.
bool liveBlurSupported = !kIsWeb;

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

/// A frosted-glass panel that falls back to the solid [JariyaTheme.surface] fill.
class GlassSurface extends StatefulWidget {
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
  State<GlassSurface> createState() => _GlassSurfaceState();
}

class _GlassSurfaceState extends State<GlassSurface> with SingleTickerProviderStateMixin {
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
    final run = widget.sheen && glassOn(context);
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
    final glass = glassOn(context);
    final radius = widget.radius ?? BorderRadius.circular(20);
    final decoration = BoxDecoration(
      borderRadius: radius,
      color: glass ? null : t.surface,
      gradient: glass
          ? LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: liveBlurSupported
                  ? [t.glassTop, t.glassBottom]
                  : [_frosted(t, t.glassTop), _frosted(t, t.glassBottom)],
            )
          : null,
      border: Border.all(color: t.glassEdge),
      boxShadow: t.glassShadow,
    );

    Widget content = Padding(padding: widget.padding ?? EdgeInsets.zero, child: widget.child);
    if (widget.sheen && glass) {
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
    Widget panel = DecoratedBox(
      decoration: decoration.copyWith(boxShadow: const []),
      child: content,
    );
    if (glass) {
      // Spec 4.1: a 1 px inner top highlight, clipped to the radius with the fill.
      panel = CustomPaint(
        key: const ValueKey('glass-highlight'),
        foregroundPainter: GlassHighlightPainter(t.glassHighlight),
        child: panel,
      );
    }
    return DecoratedBox(
      decoration: BoxDecoration(borderRadius: radius, boxShadow: t.glassShadow),
      child: ClipRRect(
        borderRadius: radius,
        child: glass && liveBlurSupported
            ? BackdropFilter(filter: _filter(widget.strength), child: panel)
            : panel,
      ),
    );
  }
}

/// Without a live blur, a glass stop becomes the glass laid over the page colour at
/// 94% so content scrolling underneath only faintly shows through.
Color _frosted(JariyaTheme t, Color stop) =>
    Color.alphaBlend(stop, t.bg).withValues(alpha: 0.94);

/// The glass's inner top highlight: a [width] line along the top edge, inset by the
/// 1 px border; the parent clip rounds its ends into the corners.
class GlassHighlightPainter extends CustomPainter {
  const GlassHighlightPainter(this.color, {this.width = 1});
  final Color color;
  final double width;

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Rect.fromLTWH(0, 1, size.width, width), Paint()..color = color);
  }

  @override
  bool shouldRepaint(GlassHighlightPainter old) => old.color != color || old.width != width;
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
