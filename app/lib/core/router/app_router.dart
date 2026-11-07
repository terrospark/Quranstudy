import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/features/home/home_shell.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  return GoRouter(
    initialLocation: '/read',
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => HomeShell(navigationShell: shell),
        branches: [
          _branch('/read', 'Read'),
          _branch('/wird', 'Daily wird'),
          _branch('/hifz', 'Memorization'),
          _branch('/learn', 'Learn to read'),
          _branch('/more', 'More'),
        ],
      ),
    ],
  );
});

StatefulShellBranch _branch(String path, String title) => StatefulShellBranch(
  routes: [
    GoRoute(
      path: path,
      builder: (context, state) => PlaceholderScreen(title: title),
    ),
  ],
);
