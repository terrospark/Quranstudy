import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/haptics.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/motion.dart';
import 'package:jariya/core/noor/tokens.dart';

/// Height of the floating tab bar.
const kTabBarHeight = 64.0;

const _kBarMargin = 16.0;
const _kBarBottomGap = 12.0;
const _kTuckedWidth = 136.0;
const _kContinueSize = 50.0;
const _kContinueGap = 8.0;

/// Width below which the phone layout (tab bar) is used.
const kWideBreakpoint = 600.0;

/// Bottom padding a tab root screen adds to its scrollable content so the last item
/// clears the expanded tab bar (and the safe area). Zero bar on wide layouts.
double shellBottomInset(BuildContext context) {
  final mq = MediaQuery.of(context);
  final safe = mq.viewPadding.bottom;
  if (mq.size.width >= kWideBreakpoint) return safe + 24;
  return safe + kTabBarHeight + _kBarBottomGap + 24;
}

/// A destination in the tab bar and the sidebar.
class ShellDestination {
  const ShellDestination({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    this.visible = true,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final bool visible;
}

/// Whether the tab bar is tucked into its pill (set from the active branch's scrolling).
class ShellTucked extends Notifier<bool> {
  @override
  bool build() => false;

  void tuck() => state = true;
  void expand() => state = false;
}

final shellTuckedProvider = NotifierProvider<ShellTucked, bool>(ShellTucked.new);

/// Floating glass tab bar. Tucks into a pill with a "continue" button while scrolling down.
class TuckingTabBar extends ConsumerStatefulWidget {
  const TuckingTabBar({
    required this.items,
    required this.index,
    required this.onSelect,
    required this.tucked,
    this.onContinue,
    this.onExpand,
    super.key,
  });

  final List<ShellDestination> items;

  /// Index into [items] of the current destination.
  final int index;
  final ValueChanged<int> onSelect;
  final bool tucked;
  final VoidCallback? onContinue;

  /// Called when the tucked pill is tapped.
  final VoidCallback? onExpand;

  @override
  ConsumerState<TuckingTabBar> createState() => _TuckingTabBarState();
}

class _TuckingTabBarState extends ConsumerState<TuckingTabBar> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController.unbounded(
    vsync: this,
    value: widget.tucked ? 1 : 0,
  );

  @override
  void didUpdateWidget(TuckingTabBar old) {
    super.didUpdateWidget(old);
    if (old.tucked != widget.tucked) {
      final to = widget.tucked ? 1.0 : 0.0;
      if (motionOn(context)) {
        _c.animateWith(SpringSimulation(JariyaSprings.snappy, _c.value, to, _c.velocity));
      } else {
        _c.value = to;
      }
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
    return MediaQuery.withClampedTextScaling(
      maxScaleFactor: 1.3,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(_kBarMargin, 0, _kBarMargin, _kBarBottomGap),
        child: SafeArea(
          top: false,
          child: Align(
            alignment: Alignment.bottomLeft,
            child: LayoutBuilder(
              builder: (context, box) => AnimatedBuilder(
                animation: _c,
                builder: (context, _) {
                  final v = _c.value;
                  // Snap the spring's tail so only one of the two layouts remains once settled.
                  final raw = v.clamp(0.0, 1.0);
                  final p = raw < 0.01 ? 0.0 : (raw > 0.99 ? 1.0 : raw);
                  final showContinue = widget.onContinue != null;
                  final cw = showContinue ? p * (_kContinueSize + _kContinueGap) : 0.0;
                  final width = (box.maxWidth - (box.maxWidth - _kTuckedWidth) * p - cw).clamp(
                    _kTuckedWidth,
                    box.maxWidth,
                  );
                  return Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      SizedBox(
                        width: width,
                        height: kTabBarHeight,
                        child: GlassSurface(
                          strength: GlassStrength.bar,
                          radius: BorderRadius.circular(kTabBarHeight / 2),
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              if (p < 1)
                                Opacity(
                                  opacity: 1 - p,
                                  child: IgnorePointer(ignoring: p > 0.5, child: _expanded(t)),
                                ),
                              if (p > 0) Opacity(opacity: p, child: _tucked(t)),
                            ],
                          ),
                        ),
                      ),
                      if (showContinue && p > 0)
                        Align(
                          alignment: Alignment.centerLeft,
                          widthFactor: p,
                          child: Opacity(
                            opacity: p,
                            child: Padding(
                              padding: const EdgeInsets.only(left: _kContinueGap),
                              child: _ContinueButton(onTap: widget.onContinue!, scale: p),
                            ),
                          ),
                        ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _expanded(JariyaTheme t) => Padding(
    padding: const EdgeInsets.all(6),
    child: Row(
      children: [
        for (var i = 0; i < widget.items.length; i++)
          if (widget.items[i].visible)
            Expanded(
              child: _TabCell(
                key: ValueKey('tab-${widget.items[i].label}'),
                item: widget.items[i],
                selected: i == widget.index,
                onTap: () {
                  if (i != widget.index) Haptics.select();
                  widget.onSelect(i);
                },
              ),
            ),
      ],
    ),
  );

  Widget _tucked(JariyaTheme t) {
    final item = widget.items[widget.index];
    return Semantics(
      button: true,
      label: '${item.label}, show tab bar',
      excludeSemantics: true,
      child: Material(
        type: MaterialType.transparency,
        child: InkWell(
          key: const ValueKey('tab-pill'),
          customBorder: const StadiumBorder(),
          onTap: widget.onExpand,
          child: Center(
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(item.selectedIcon, size: 22, color: t.ink),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    item.label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontFamily: NoorFonts.inter,
                      fontWeight: FontWeight.w600,
                      fontSize: 13,
                      color: t.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _TabCell extends StatelessWidget {
  const _TabCell({required this.item, required this.selected, required this.onTap, super.key});

  final ShellDestination item;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    final fg = selected ? t.bg : t.muted;
    return Semantics(
      button: true,
      selected: selected,
      label: item.label,
      excludeSemantics: true,
      child: Material(
        color: selected ? t.ink : Colors.transparent,
        shape: const StadiumBorder(),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: onTap,
          child: Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(selected ? item.selectedIcon : item.icon, size: 22, color: fg),
                  const SizedBox(height: 2),
                  FittedBox(
                    fit: BoxFit.scaleDown,
                    child: Text(
                      item.label,
                      maxLines: 1,
                      style: TextStyle(
                        fontFamily: NoorFonts.inter,
                        fontWeight: FontWeight.w600,
                        fontSize: 11,
                        color: fg,
                      ),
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

class _ContinueButton extends StatelessWidget {
  const _ContinueButton({required this.onTap, required this.scale});

  final VoidCallback onTap;
  final double scale;

  @override
  Widget build(BuildContext context) {
    final t = context.jariya;
    return Transform.scale(
      scale: 0.6 + 0.4 * scale,
      child: SizedBox(
        key: const ValueKey('tab-continue'),
        width: _kContinueSize,
        height: _kContinueSize,
        child: GlassSurface(
          strength: GlassStrength.bar,
          radius: BorderRadius.circular(_kContinueSize / 2),
          child: Semantics(
            button: true,
            label: 'Continue reading',
            excludeSemantics: true,
            child: Material(
              type: MaterialType.transparency,
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: onTap,
                child: Center(child: Icon(Icons.play_arrow_rounded, size: 26, color: t.ink)),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
