import 'package:flutter/material.dart';
import 'package:jariya/core/noor/noor_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Glass card: white 5% fill, 1 px hairline, optional soft glow.
class NoorCard extends StatelessWidget {
  const NoorCard({
    required this.child,
    this.padding = const EdgeInsets.all(20),
    this.radius = NoorRadii.r24,
    this.glow = false,
    this.onTap,
    super.key,
  });

  final Widget child;
  final EdgeInsets padding;
  final double radius;
  final bool glow;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final borderRadius = BorderRadius.circular(radius);
    final showGlow = glow && NoorTheme.of(context).effects;
    final content = Padding(padding: padding, child: child);
    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: borderRadius,
        boxShadow: showGlow
            ? [BoxShadow(color: NoorColors.sky.withValues(alpha: 0.10), blurRadius: 24)]
            : null,
      ),
      child: Material(
        color: NoorColors.glassFill,
        shape: RoundedRectangleBorder(
          borderRadius: borderRadius,
          side: const BorderSide(color: NoorColors.glassLine),
        ),
        clipBehavior: Clip.antiAlias,
        child: onTap == null
            ? content
            : InkWell(
                onTap: onTap,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                  child: content,
                ),
              ),
      ),
    );
  }
}
