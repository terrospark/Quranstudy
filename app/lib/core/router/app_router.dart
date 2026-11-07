import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/features/account/ui/consent_panel.dart';
import 'package:jariya/features/account/ui/profiles_screen.dart';
import 'package:jariya/features/hifz/ui/hifz_screen.dart';
import 'package:jariya/features/home/home_shell.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';
import 'package:jariya/features/onboarding/ui/onboarding_screen.dart';
import 'package:jariya/features/reader/ui/reader_screen.dart';
import 'package:jariya/features/reader/ui/surah_list_screen.dart';
import 'package:jariya/features/wird/ui/wird_screen.dart';

final appRouterProvider = Provider<GoRouter>((ref) {
  // Re-run redirects when onboarding status changes.
  final refresh = ValueNotifier<int>(0);
  ref
    ..listen(onboardingStatusProvider, (_, _) => refresh.value++)
    ..onDispose(refresh.dispose);

  return GoRouter(
    initialLocation: '/read',
    refreshListenable: refresh,
    redirect: (context, state) {
      final status = ref.read(onboardingStatusProvider);
      final atOnboarding = state.matchedLocation.startsWith('/onboarding');
      if (status == OnboardingStatus.needed && !atOnboarding) return '/onboarding';
      return null;
    },
    routes: [
      GoRoute(path: '/onboarding', builder: (_, _) => const OnboardingScreen()),
      GoRoute(
        path: '/profiles',
        builder: (_, _) => const ProfilesScreen(),
        routes: [
          GoRoute(
            path: 'add',
            builder: (_, state) =>
                AddLearnerScreen(kind: state.uri.queryParameters['kind'] ?? 'child'),
          ),
        ],
      ),
      GoRoute(
        path: '/consent',
        builder: (_, _) => Scaffold(
          appBar: AppBar(title: const Text('Parental consent')),
          body: const Padding(padding: EdgeInsets.all(16), child: ConsentPanel()),
        ),
      ),
      StatefulShellRoute.indexedStack(
        builder: (context, state, shell) => HomeShell(navigationShell: shell),
        branches: [
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/read',
                builder: (_, _) => const SurahListScreen(),
                routes: [
                  GoRoute(
                    path: 'surah/:id',
                    builder: (_, state) => ReaderScreen(
                      chapterId: int.parse(state.pathParameters['id']!),
                      initialVerse: int.tryParse(state.uri.queryParameters['verse'] ?? ''),
                    ),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/wird', builder: (_, _) => const WirdScreen())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/hifz',
                builder: (_, _) => const HifzScreen(),
                routes: [
                  GoRoute(
                    path: 'surah/:id',
                    builder: (_, state) =>
                        SurahHifzScreen(chapterId: int.parse(state.pathParameters['id']!)),
                  ),
                ],
              ),
            ],
          ),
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
