import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

enum NoorButtonKind { primary, secondary, progress }

/// Pill button, minimum height 52.
class NoorButton extends StatelessWidget {
  const NoorButton({
    required this.label,
    required this.onPressed,
    this.kind = NoorButtonKind.primary,
    this.icon,
    this.trailingIcon,
    this.expand = true,
    super.key,
  });

  final String label;
  final VoidCallback? onPressed;
  final NoorButtonKind kind;
  final IconData? icon;
  final IconData? trailingIcon;
  final bool expand;

  @override
  Widget build(BuildContext context) {
    final (Color fill, Color fg, Color? border) = switch (kind) {
      NoorButtonKind.primary => (context.jariya.buttonFill, context.jariya.buttonInk, null),
      NoorButtonKind.secondary => (
        context.jariya.glassTop,
        context.jariya.ink,
        context.jariya.glassEdge,
      ),
      NoorButtonKind.progress => (context.jariya.accent, context.jariya.bg, null),
    };
    final radius = BorderRadius.circular(NoorRadii.r32);
    final row = Row(
      mainAxisSize: expand ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (icon != null) ...[Icon(icon, size: 20, color: fg), const SizedBox(width: 8)],
        Flexible(
          child: Text(
            label,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontFamily: NoorFonts.inter,
              fontWeight: FontWeight.w600,
              fontSize: 16,
              color: fg,
            ),
          ),
        ),
        if (trailingIcon != null) ...[
          const SizedBox(width: 8),
          Icon(trailingIcon, size: 20, color: fg),
        ],
      ],
    );
    return Opacity(
      opacity: onPressed == null ? 0.4 : 1,
      child: Material(
        type: MaterialType.transparency,
        child: Ink(
          decoration: BoxDecoration(
            color: fill,
            borderRadius: radius,
            border: border == null ? null : Border.all(color: border),
          ),
          child: InkWell(
            onTap: onPressed,
            borderRadius: radius,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 52, minWidth: 52),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 14),
                child: row,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
