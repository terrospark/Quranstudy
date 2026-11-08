import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

class PillBarItem {
  const PillBarItem({
    required this.icon,
    required this.tooltip,
    required this.onTap,
    this.raised = false,
    this.glow = false,
    this.onLongPress,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback? onTap;
  final bool raised;

  /// Soft white glow behind a raised item (callers pass it only when effects are on).
  final bool glow;

  /// Optional long-press action (e.g. extra options for a play button).
  final VoidCallback? onLongPress;
}

/// Floating rounded bar of icon buttons; the raised item is a white circle.
class PillBar extends StatelessWidget {
  const PillBar({required this.items, super.key});

  final List<PillBarItem> items;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.jariya.surface,
      borderRadius: BorderRadius.circular(NoorRadii.r32),
      border: Border.all(color: context.jariya.glassEdge),
      boxShadow: [
        BoxShadow(
          color: context.jariya.brightness == Brightness.dark
              ? Colors.black.withValues(alpha: 0.4)
              : context.jariya.ink.withValues(alpha: 0.12),
          blurRadius: 20,
          offset: const Offset(0, 8),
        ),
      ],
    ),
    child: Padding(
      padding: const EdgeInsets.all(6),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < items.length; i++)
            _PillButton(key: ValueKey('pill-$i'), item: items[i]),
        ],
      ),
    ),
  );
}

class _PillButton extends StatelessWidget {
  const _PillButton({required this.item, super.key});

  final PillBarItem item;

  @override
  Widget build(BuildContext context) {
    final size = item.raised ? 52.0 : 48.0;
    final button = Material(
      color: item.raised ? context.jariya.buttonFill : Colors.transparent,
      shape: const CircleBorder(),
      child: InkWell(
        customBorder: const CircleBorder(),
        onTap: item.onTap,
        onLongPress: item.onLongPress,
        child: SizedBox(
          width: size,
          height: size,
          child: Icon(
            item.icon,
            size: 24,
            color: item.raised ? context.jariya.buttonInk : context.jariya.soft,
          ),
        ),
      ),
    );
    return Tooltip(
      message: item.tooltip,
      child: item.raised && item.glow
          ? DecoratedBox(
              key: const Key('pill-glow'),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                boxShadow: [
                  BoxShadow(color: context.jariya.ink.withValues(alpha: 0.26), blurRadius: 24),
                ],
              ),
              child: button,
            )
          : button,
    );
  }
}
