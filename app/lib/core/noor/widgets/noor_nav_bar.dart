import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Floating bottom navigation bar.
class NoorNavBar extends StatelessWidget {
  const NoorNavBar({required this.index, required this.onSelect, required this.items, super.key});

  final int index;
  final ValueChanged<int> onSelect;
  final List<({IconData icon, String label})> items;

  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(
      color: context.jariya.surface,
      borderRadius: BorderRadius.circular(28),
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
        children: [
          for (var i = 0; i < items.length; i++)
            Expanded(
              child: _NavItem(
                key: ValueKey('nav-${items[i].label}'),
                icon: items[i].icon,
                label: items[i].label,
                selected: i == index,
                onTap: () => onSelect(i),
              ),
            ),
        ],
      ),
    ),
  );
}

class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
    super.key,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg = selected ? context.jariya.buttonInk : context.jariya.muted;
    final radius = BorderRadius.circular(22);
    return Tooltip(
      message: label,
      child: Semantics(
        button: true,
        selected: selected,
        label: label,
        excludeSemantics: true,
        child: Material(
          color: selected ? context.jariya.buttonFill : Colors.transparent,
          borderRadius: radius,
          child: InkWell(
            borderRadius: radius,
            onTap: onTap,
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 52, minWidth: 44),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(icon, size: 22, color: fg),
                  const SizedBox(height: 2),
                  Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: NoorFonts.inter,
                      fontWeight: FontWeight.w500,
                      fontSize: 11,
                      color: fg,
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
