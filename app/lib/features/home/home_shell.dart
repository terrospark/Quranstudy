import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/sidebar.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/daily_portion/domain/continue_reading.dart';

/// Navigation shell for the adult/teen experience: a tucking glass tab bar on phones and
/// a collapsible sidebar from 600 dp.
class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  static const destinations = <ShellDestination>[
    ShellDestination(icon: Icons.home_outlined, selectedIcon: Icons.home, label: 'Today'),
    ShellDestination(icon: Icons.menu_book_outlined, selectedIcon: Icons.menu_book, label: 'Read'),
    ShellDestination(icon: Icons.star_outline, selectedIcon: Icons.star, label: 'Memorize'),
    // Words has no route until part 3.
    ShellDestination(
      icon: Icons.translate_outlined,
      selectedIcon: Icons.translate,
      label: 'Words',
      visible: false,
    ),
    ShellDestination(icon: Icons.people_outline, selectedIcon: Icons.people, label: 'Family'),
  ];

  /// Branch index behind each destination (-1: no route yet).
  static const _branchOf = [0, 1, 2, -1, 3];

  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  // Keeps the branches alive when the layout switches between bar and sidebar.
  final GlobalKey<State<StatefulWidget>> _contentKey = GlobalKey();

  int get _index => HomeShell._branchOf.indexOf(widget.navigationShell.currentIndex);

  void _select(int i) {
    final branch = HomeShell._branchOf[i];
    if (branch < 0) return;
    ref.read(shellTuckedProvider.notifier).expand();
    widget.navigationShell.goBranch(
      branch,
      initialLocation: branch == widget.navigationShell.currentIndex,
    );
  }

  bool _onScroll(UserScrollNotification n) {
    if (n.metrics.axis != Axis.vertical) return false;
    final tucked = ref.read(shellTuckedProvider.notifier);
    switch (n.direction) {
      case ScrollDirection.reverse:
        tucked.tuck();
      case ScrollDirection.forward:
        tucked.expand();
      case ScrollDirection.idle:
        break;
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= kWideBreakpoint;
    final content = KeyedSubtree(
      key: _contentKey,
      child: NotificationListener<UserScrollNotification>(
        onNotification: _onScroll,
        child: widget.navigationShell,
      ),
    );
    if (wide) {
      return Scaffold(
        body: Row(
          children: [
            JariyaSidebar(
              items: HomeShell.destinations,
              index: _index,
              onSelect: _select,
              footer: const ProfileButton(),
            ),
            Expanded(child: content),
          ],
        ),
      );
    }
    final continuePath = ref.watch(continueReadingPathProvider);
    return Scaffold(
      body: Stack(
        children: [
          Positioned.fill(child: content),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: TuckingTabBar(
              items: HomeShell.destinations,
              index: _index,
              onSelect: _select,
              tucked: ref.watch(shellTuckedProvider),
              onExpand: ref.read(shellTuckedProvider.notifier).expand,
              onContinue: continuePath == null ? null : () => context.push(continuePath),
            ),
          ),
        ],
      ),
    );
  }
}
