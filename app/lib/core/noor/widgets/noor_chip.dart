import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Small selectable pill.
class NoorChip extends StatelessWidget {
  const NoorChip({required this.label, this.selected = false, this.onTap, this.icon, super.key});

  final String label;
  final bool selected;
  final VoidCallback? onTap;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? context.jariya.buttonInk : context.jariya.soft;
    final radius = BorderRadius.circular(NoorRadii.r32);
    return Semantics(
      button: onTap != null,
      selected: selected,
      child: Material(
        type: MaterialType.transparency,
        child: Ink(
          decoration: BoxDecoration(
            color: selected ? context.jariya.buttonFill : context.jariya.glassTop,
            borderRadius: radius,
            border: Border.all(
              color: selected ? context.jariya.buttonFill : context.jariya.glassEdge,
            ),
          ),
          child: InkWell(
            onTap: onTap,
            borderRadius: radius,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 44, minWidth: 44),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (icon != null) ...[
                      Icon(icon, size: 16, color: fg),
                      const SizedBox(width: 6),
                    ],
                    Text(
                      label,
                      style: TextStyle(
                        fontFamily: NoorFonts.inter,
                        fontWeight: FontWeight.w500,
                        fontSize: 14,
                        color: fg,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
