import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/brand.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/core/router/app_router.dart';
import 'package:jariya/features/account/data/auth_service.dart';

import '../helpers/fakes.dart';
import '../helpers/test_app.dart';

Future<GoRouter> _boot(WidgetTester tester) async {
  final overrides = await testOverrides(
    prefs: {'onboarding.status': 'skipped'},
    auth: FakeAuthService(
      user: const AuthUser(id: 'u1', email: 'a@example.org'),
    ),
    accounts: adultWithProfile(),
  );
  await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
  final container = ProviderScope.containerOf(tester.element(find.byType(JariyaApp)));
  final router = container.read(appRouterProvider);
  await tester.pump();
  return router;
}

void main() {
  testWidgets('intro shows at / once, then redirects, and does not replay', (tester) async {
    final router = await _boot(tester);
    await tester.pump();
    expect(find.byType(JeemIntro), findsOneWidget);
    await tester.pump(const Duration(milliseconds: 1600));
    await tester.pumpAndSettle();
    expect(find.byType(JeemIntro), findsNothing);
    expect(router.state.matchedLocation, '/today');

    router.go('/read');
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/read');
    router.go('/');
    await tester.pump();
    expect(find.byType(JeemIntro), findsNothing);
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/today');
    expect(find.byType(JeemIntro), findsNothing);
  });

  testWidgets('a deep link to another route never shows the intro', (tester) async {
    final router = await _boot(tester);
    router.go('/read');
    await tester.pump();
    expect(find.byType(JeemIntro), findsNothing);
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/read');
    expect(find.byType(JeemIntro), findsNothing);
  });

  testWidgets('cold start on another route marks the intro done: a later go(/) skips it', (
    tester,
  ) async {
    tester.platformDispatcher.defaultRouteNameTestValue = '/read';
    addTearDown(tester.platformDispatcher.clearDefaultRouteNameTestValue);
    final router = await _boot(tester);
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/read');
    expect(find.byType(JeemIntro), findsNothing);
    final container = ProviderScope.containerOf(tester.element(find.byType(JariyaApp)));
    expect(container.read(introDoneProvider), isTrue);

    // A profile switch or the end of onboarding goes to / later in the session.
    router.go('/');
    await tester.pump();
    expect(find.byType(JeemIntro), findsNothing);
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/today');
    expect(find.byType(JeemIntro), findsNothing);
  });

  testWidgets('an intro left before it finishes counts as done', (tester) async {
    final router = await _boot(tester);
    await tester.pump();
    expect(find.byType(JeemIntro), findsOneWidget);
    router.go('/read');
    await tester.pumpAndSettle();
    router.go('/');
    await tester.pump();
    expect(find.byType(JeemIntro), findsNothing);
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/today');
  });
}
