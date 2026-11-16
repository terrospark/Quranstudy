import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/features/hifz/domain/sky.dart';

/// 114 stars on concentric rings, one per surah. [onSelect] gets the surah number (1-114).
class QuranSky extends StatelessWidget {
  const QuranSky({
    required this.states,
    required this.onSelect,
    this.selected,
    this.highlighted = const {},
    super.key,
  });

  /// State of surah n at index n - 1.
  final List<StarState> states;

  /// Selected surah number.
  final int? selected;

  /// Surah numbers outlined by a juz filter.
  final Set<int> highlighted;
  final ValueChanged<int> onSelect;

  @override
  Widget build(BuildContext context) {
    // Glow is a visual effect only: off on slow devices and under reduced motion.
    final glow = context.jariya.effects && !MediaQuery.disableAnimationsOf(context);
    return Semantics(
      label:
          'Quran sky: one star for each of the 114 surahs. Use List view for an accessible list.',
      child: LayoutBuilder(
        builder: (context, box) {
          final size = Size(box.maxWidth, box.maxHeight);
          final stars = skyPositions(size);
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: (d) {
              final i = starAt(d.localPosition, stars);
              if (i != null) onSelect(i + 1);
            },
            child: CustomPaint(
              size: size,
              painter: _SkyPainter(
                stars: stars,
                states: states,
                selected: selected,
                highlighted: highlighted,
                glow: glow,
                theme: context.jariya,
              ),
            ),
          );
        },
      ),
    );
  }
}

class _SkyPainter extends CustomPainter {
  _SkyPainter({
    required this.stars,
    required this.states,
    required this.selected,
    required this.highlighted,
    required this.glow,
    required this.theme,
  });

  final List<Offset> stars;
  final List<StarState> states;
  final int? selected;
  final Set<int> highlighted;
  final bool glow;
  final JariyaTheme theme;

  @override
  void paint(Canvas canvas, Size size) {
    final centre = Offset(size.width / 2, size.height / 2);
    final ring = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1
      ..color = theme.glassEdge.withValues(alpha: 0.6);
    for (final f in const [0.46, 0.28]) {
      canvas.drawCircle(centre, f * size.shortestSide, ring);
    }
    if (glow) {
      canvas.drawCircle(
        centre,
        0.5 * size.shortestSide,
        Paint()
          ..shader = RadialGradient(
            colors: [theme.accent.withValues(alpha: 0.07), Colors.transparent],
          ).createShader(Rect.fromCircle(center: centre, radius: 0.5 * size.shortestSide)),
      );
    }
    for (var i = 0; i < stars.length; i++) {
      final state = i < states.length ? states[i] : StarState.none;
      final p = stars[i];
      final (Color color, double radius) = switch (state) {
        StarState.none => (theme.muted.withValues(alpha: 0.55), 1.6),
        StarState.learning => (theme.accent, 3.6),
        StarState.memorized => (theme.ink, 4.4),
      };
      if (glow && state != StarState.none) {
        canvas.drawCircle(
          p,
          radius * 2.6,
          Paint()
            ..color = color.withValues(alpha: 0.35)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 6),
        );
      }
      canvas.drawCircle(p, radius, Paint()..color = color);
      if (highlighted.contains(i + 1)) {
        canvas.drawCircle(
          p,
          radius + 5,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.5
            ..color = theme.accent,
        );
      }
      if (selected == i + 1) {
        canvas.drawCircle(
          p,
          radius + 8,
          Paint()
            ..style = PaintingStyle.stroke
            ..strokeWidth = 1.5
            ..color = theme.ink,
        );
      }
    }
  }

  @override
  bool shouldRepaint(_SkyPainter old) =>
      old.states != states ||
      old.selected != selected ||
      old.theme != theme ||
      old.highlighted != highlighted ||
      old.glow != glow ||
      old.stars.length != stars.length ||
      (stars.isNotEmpty && old.stars.first != stars.first);
}
