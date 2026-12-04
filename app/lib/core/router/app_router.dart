import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/brand.dart';
import 'package:jariya/core/jariya/shimmer.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/consent_panel.dart';
import 'package:jariya/features/account/ui/profiles_screen.dart';
import 'package:jariya/features/daily_portion/ui/daily_portion_screen.dart';
import 'package:jariya/features/family/ui/family_screen.dart';
import 'package:jariya/features/hifz/ui/hifz_screen.dart';
import 'package:jariya/features/hifz/ui/memorize_screen.dart';
import 'package:jariya/features/home/home_shell.dart';
import 'package:jariya/features/info/info_screens.dart';
import 'package:jariya/features/kids/ui/kids_screens.dart';
import 'package:jariya/features/lessons/ui/learn_screen.dart';
import 'package:jariya/features/lessons/ui/lesson_screen.dart';
import 'package:jariya/features/onboarding/domain/onboarding.dart';
import 'package:jariya/features/onboarding/ui/onboarding_screen.dart';
import 'package:jariya/features/reader/ui/reader_screen.dart';
import 'package:jariya/features/reader/ui/surah_list_screen.dart';
import 'package:jariya/features/today/ui/today_screen.dart';

/// True once the opening has played, been skipped (reduced motion) or been passed
/// by a cold start on another route. The app starts its low-end frame sample then.
final introDoneProvider = NotifierProvider<IntroDone, bool>(IntroDone.new);

class IntroDone extends Notifier<bool> {
  @override
  bool build() => false;

  void markDone() {
    if (!state) state = true;
  }
}

final appRouterProvider = Provider<GoRouter>((ref) {
  // Re-run redirects when onboarding status changes.
  final refresh = ValueNotifier<int>(0);
  ref
    ..listen(onboardingStatusProvider, (_, _) => refresh.value++)
    ..listen(childModeProvider, (_, _) => refresh.value++)
    ..listen(meProvider, (_, _) => refresh.value++)
    ..onDispose(refresh.dispose);

  // Full-screen routes (reader, reviews) open on this navigator so they cover the shell.
  final rootKey = GlobalKey<NavigatorState>(debugLabel: 'root');

  // The drawn-in ج opening plays once per app launch, not on every visit to `/`.
  var introDone = false;
  void markIntroDone() {
    if (introDone) return;
    introDone = true;
    // Redirects may run while widgets build; publish the change after it.
    scheduleMicrotask(() => ref.read(introDoneProvider.notifier).markDone());
  }

  return GoRouter(
    navigatorKey: rootKey,
    initialLocation: '/',
    refreshListenable: refresh,
    redirect: (context, state) {
      final status = ref.read(onboardingStatusProvider);
      final atOnboarding = state.matchedLocation.startsWith('/onboarding');
      if (status == OnboardingStatus.needed && !atOnboarding) return '/onboarding';
      final location = state.matchedLocation;
      if (location == '/hifz' || location.startsWith('/hifz/')) {
        return state.uri.toString().replaceFirst('/hifz', '/memorize');
      }
      final childRedirect = childModeRedirect(
        childMode: ref.read(childModeProvider),
        location: location,
      );
      if (childRedirect != null) return childRedirect;
      // Any other location (a cold-start deep link, the onboarding redirect, leaving
      // the intro early) means the opening is over for this launch: a later go('/')
      // from a profile switch or the end of onboarding must not replay it.
      if (location != '/') markIntroDone();
      if (location == '/') {
        // Wait for the account to load, then pick the landing tab.
        if (!introDone || ref.read(meProvider).isLoading) return null;
        return ref.read(activeLearnerProvider) != null ? '/today' : '/read';
      }
      return null;
    },
    routes: [
      GoRoute(
        path: '/',
        builder: (_, _) => introDone
            ? const Scaffold(body: Center(child: ShimmerPlaceholder(width: 160, height: 24)))
            : Scaffold(
                body: JeemIntro(
                  onDone: () {
                    markIntroDone();
                    refresh.value++;
                  },
                ),
              ),
      ),
      GoRoute(path: '/daily-portion', builder: (_, _) => const DailyPortionScreen()),
      GoRoute(
        path: '/learn',
        builder: (_, _) => const LearnScreen(),
        routes: [
          GoRoute(
            path: 'lesson/:id',
            builder: (_, state) => LessonScreen(lessonId: state.pathParameters['id']!),
          ),
        ],
      ),
      GoRoute(path: '/account/support', builder: (_, _) => const SupportScreen()),
      GoRoute(path: '/account/settings', builder: (_, _) => const SettingsScreen()),
      GoRoute(path: '/account/privacy', builder: (_, _) => const PrivacyPolicyScreen()),
      GoRoute(path: '/account/about', builder: (_, _) => const AboutCreditsScreen()),
      GoRoute(path: '/onboarding', builder: (_, _) => const OnboardingScreen()),
      GoRoute(
        path: '/kids',
        builder: (_, _) => const KidsHomeScreen(),
        routes: [
          GoRoute(path: 'listen', builder: (_, _) => const KidsListenScreen()),
          GoRoute(path: 'stars', builder: (_, _) => const KidsStarsScreen()),
          GoRoute(
            path: 'learn',
            builder: (_, _) => const LearnScreen(basePath: '/kids/learn'),
            routes: [
              GoRoute(
                path: 'lesson/:id',
                builder: (_, state) => LessonScreen(lessonId: state.pathParameters['id']!),
              ),
            ],
          ),
        ],
      ),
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
            routes: [GoRoute(path: '/today', builder: (_, _) => const TodayScreen())],
          ),
          StatefulShellBranch(
            routes: [
              GoRoute(
                path: '/read',
                builder: (_, _) => const SurahListScreen(),
                routes: [
                  GoRoute(
                    path: 'surah/:id',
                    parentNavigatorKey: rootKey,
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
            routes: [
              GoRoute(
                path: '/memorize',
                builder: (_, _) => const MemorizeScreen(),
                routes: [
                  GoRoute(
                    path: 'list',
                    builder: (_, state) => HifzScreen(initialTab: state.uri.queryParameters['tab']),
                  ),
                  GoRoute(
                    path: 'surah/:id',
                    parentNavigatorKey: rootKey,
                    builder: (_, state) =>
                        SurahHifzScreen(chapterId: int.parse(state.pathParameters['id']!)),
                  ),
                ],
              ),
            ],
          ),
          StatefulShellBranch(
            routes: [GoRoute(path: '/family', builder: (_, _) => const FamilyScreen())],
          ),
        ],
      ),
    ],
  );
});

/// Child profiles stay inside the child-mode screens. Profiles (behind the parent gate)
/// is the only way out.
String? childModeRedirect({required bool childMode, required String location}) {
  final inKids = location == '/kids' || location.startsWith('/kids/');
  if (childMode && !inKids && location != '/profiles') return '/kids';
  if (!childMode && inKids) return '/read';
  return null;
}
