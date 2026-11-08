import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/core/router/app_router.dart';
import 'package:jariya/features/account/ui/profile_button.dart';

import 'helpers/test_app.dart';

void main() {
  testWidgets('profile button opens a sheet with the account items', (tester) async {
    tester.view
      ..physicalSize = const Size(390, 844)
      ..devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final overrides = await testOverrides(prefs: {'onboarding.status': 'skipped'});
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    await tester.tap(find.byType(ProfileButton));
    await tester.pumpAndSettle();
    for (final t in [
      'Profiles',
      'Settings',
      'Support Jariya',
      'Privacy policy',
      'About & credits',
    ]) {
      expect(find.text(t), findsOneWidget);
    }
    await tester.tap(find.text('About & credits'));
    await tester.pumpAndSettle();
    expect(find.text('About & credits'), findsWidgets);
  });

  testWidgets('/hifz/surah/1 redirects to /memorize/surah/1', (tester) async {
    final overrides = await testOverrides(prefs: {'onboarding.status': 'skipped'});
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(Scaffold).first));
    final router = container.read(appRouterProvider)..go('/hifz/surah/1');
    await tester.pumpAndSettle();
    expect(router.state.matchedLocation, '/memorize/surah/1');
  });
}
