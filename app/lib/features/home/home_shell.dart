import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

/// Bottom-navigation shell for the adult/teen experience.
class HomeShell extends StatelessWidget {
  const HomeShell({required this.navigationShell, super.key});

  final StatefulNavigationShell navigationShell;

  static const destinations = <NavigationDestination>[
    NavigationDestination(icon: Icon(Icons.menu_book_outlined), label: 'Read'),
    NavigationDestination(icon: Icon(Icons.today_outlined), label: 'Wird'),
    NavigationDestination(icon: Icon(Icons.psychology_outlined), label: 'Hifz'),
    NavigationDestination(icon: Icon(Icons.school_outlined), label: 'Learn'),
    NavigationDestination(icon: Icon(Icons.more_horiz), label: 'More'),
  ];

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: navigationShell,
      bottomNavigationBar: NavigationBar(
        selectedIndex: navigationShell.currentIndex,
        destinations: destinations,
        onDestinationSelected: (i) =>
            navigationShell.goBranch(i, initialLocation: i == navigationShell.currentIndex),
      ),
    );
  }
}
