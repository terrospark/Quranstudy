import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/widgets.dart';

/// Bottom-navigation shell for the adult/teen experience.
class HomeShell extends StatelessWidget {
  const HomeShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  static const items = <({IconData icon, String label})>[
    (icon: Icons.home_outlined, label: 'Today'),
    (icon: Icons.menu_book_outlined, label: 'Read'),
    (icon: Icons.star_outline, label: 'Memorize'),
    (icon: Icons.people_outline, label: 'Family'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
          child: NoorNavBar(
            index: navigationShell.currentIndex,
            items: items,
            onSelect: (i) =>
                navigationShell.goBranch(i, initialLocation: i == navigationShell.currentIndex),
          ),
        ),
      ),
    );
  }
}
