import 'package:flutter/material.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/haptics.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Collapsible glass sidebar for wide screens (260 dp, or 72 dp icons only).
class JariyaSidebar extends StatefulWidget {
  const JariyaSidebar({
    required this.items,
    required this.index,
    required this.onSelect,
    this.footer,
    super.key,
  });

  final List<ShellDestination> items;
  final int index;
  final ValueChanged<int> onSelect;
  final Widget? footer;

  @override
  State<JariyaSidebar> createState() => _JariyaSidebarState();
}

class _JariyaSidebarState extends State<JariyaSidebar> {
  bool _collapsed = false;

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final width = _collapsed ? 72.0 : 260.0;
    final radius = BorderRadius.circular(28);
    return AnimatedContainer(
      duration: motionOn(context) ? const Duration(milliseconds: 260) : Duration.zero,
      curve: Curves.easeOutCubic,
      width: width,
      child: SafeArea(
        right: false,
        child: Padding(
          padding: EdgeInsets.all(_collapsed ? 8 : 12),
          child: GlassSurface(
            strength: GlassStrength.bar,
            radius: radius,
            child: Padding(
              padding: EdgeInsets.all(_collapsed ? 4 : 8),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Align(
                    alignment: _collapsed ? Alignment.center : Alignment.centerRight,
                    child: IconButton(
                      tooltip: _collapsed ? 'Expand sidebar' : 'Collapse sidebar',
                      constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
                      icon: Icon(
                        _collapsed
                            ? Icons.keyboard_double_arrow_right
                            : Icons.keyboard_double_arrow_left,
                        color: t.muted,
                      ),
                      onPressed: () => setState(() => _collapsed = !_collapsed),
                    ),
                  ),
                  for (var i = 0; i < widget.items.length; i++)
                    if (widget.items[i].visible)
                      _SidebarItem(
                        key: ValueKey('side-${widget.items[i].label}'),
                        item: widget.items[i],
                        selected: i == widget.index,
                        collapsed: _collapsed,
                        onTap: () {
                          if (i != widget.index) Haptics.select();
                          widget.onSelect(i);
                        },
                      ),
                  const Spacer(),
                  if (widget.footer != null) Center(child: widget.footer),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _SidebarItem extends StatelessWidget {
  const _SidebarItem({
    required this.item,
    required this.selected,
    required this.collapsed,
    required this.onTap,
    super.key,
  });

  final ShellDestination item;
  final bool selected;
  final bool collapsed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final fg = selected ? t.bg : t.soft;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2),
      child: Semantics(
        button: true,
        selected: selected,
        label: item.label,
        excludeSemantics: true,
        child: Tooltip(
          message: collapsed ? item.label : '',
          child: Material(
            color: selected ? t.ink : Colors.transparent,
            shape: const StadiumBorder(),
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: onTap,
              child: SizedBox(
                height: 48,
                child: Row(
                  mainAxisAlignment: collapsed ? MainAxisAlignment.center : MainAxisAlignment.start,
                  children: [
                    if (!collapsed) const SizedBox(width: 16),
                    Icon(selected ? item.selectedIcon : item.icon, size: 22, color: fg),
                    if (!collapsed) ...[
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          item.label,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontFamily: NoorFonts.inter,
                            fontWeight: FontWeight.w600,
                            fontSize: 15,
                            color: fg,
                          ),
                        ),
                      ),
                    ],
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
