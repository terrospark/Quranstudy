import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  testWidgets('shows exactly the four visible tabs and starts on Read without a learner', (
    tester,
  ) async {
    final overrides = await testOverrides(prefs: {'onboarding.status': 'skipped'});
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    for (final label in ['Today', 'Read', 'Memorize', 'Family']) {
      expect(find.text(label), findsWidgets);
    }
    for (final label in ['Daily Portion', 'Hifz', 'Learn', 'More', 'Words']) {
      expect(find.text(label), findsNothing);
    }
    expect(find.text('Al-Fatihah'), findsOneWidget);
    await tester.tap(find.text('Family'));
    await tester.pumpAndSettle();
    expect(find.text('Family'), findsWidgets);
  });

  testWidgets('a signed-in adult lands on Today', (tester) async {
    final accounts = adultWithProfile();
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'skipped'},
      auth: FakeAuthService(
        user: const AuthUser(id: 'u1', email: 'a@example.org'),
      ),
      accounts: accounts,
    );
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    expect(find.text('Al-Fatihah'), findsNothing);
    expect(find.text('Today'), findsWidgets);
  });
}
