import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/info/info_screens.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  const adult = AuthUser(id: 'u1', email: 'a@example.org');

  Future<void> openSheet(WidgetTester tester) async {
    await tester.tap(find.byType(ProfileButton));
    await tester.pumpAndSettle();
  }

  Future<void> openMore(WidgetTester tester, List<Object> overrides) async {
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.resetPhysicalSize);
    await tester.pumpWidget(jariyaScope(overrides: overrides.cast(), child: const JariyaApp()));
    await tester.pumpAndSettle();
    await openSheet(tester);
  }

  testWidgets('Support Jariya explains the waqf and only links out, with no payments', (
    tester,
  ) async {
    final opened = <Uri>[];
    await openMore(
      tester,
      await testOverrides(
        prefs: {'onboarding.status': 'skipped'},
        extra: [
          linkOpenerProvider.overrideWithValue((uri) async {
            opened.add(uri);
            return true;
          }),
        ],
      ),
    );
    await tester.tap(find.text('Support Jariya'));
    await tester.pumpAndSettle();
    expect(find.text('Jariya is a waqf'), findsOneWidget);
    expect(
      find.textContaining(RegExp('donat|pay now|subscribe', caseSensitive: false)),
      findsNothing,
    );
    final visit = find.text('Visit the Alameen Foundation website');
    await tester.scrollUntilVisible(visit, 200, scrollable: find.byType(Scrollable).last);
    await tester.tap(visit);
    expect(opened, [Uri.parse('https://example.org')]);
  });

  testWidgets('privacy policy and credits screens render', (tester) async {
    await openMore(tester, await testOverrides(prefs: {'onboarding.status': 'skipped'}));
    await tester.tap(find.text('Privacy policy'));
    await tester.pumpAndSettle();
    expect(find.text('Jariya privacy policy'), findsOneWidget);
    expect(find.textContaining('Nigeria Data Protection Act 2023'), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await openSheet(tester);
    await tester.tap(find.text('About & credits'));
    await tester.pumpAndSettle();
    expect(find.textContaining('provided by Quran Foundation'), findsWidgets);
  });

  testWidgets('deleting the account removes data and returns to onboarding', (tester) async {
    final accounts = adultWithProfile();
    final auth = FakeAuthService(user: adult);
    await openMore(
      tester,
      await testOverrides(prefs: {'onboarding.status': 'done'}, auth: auth, accounts: accounts),
    );
    await tester.tap(find.text('Settings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete my account'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete everything'));
    await tester.pumpAndSettle();
    expect(accounts.account, isNull);
    expect(accounts.learners, isEmpty);
    expect(auth.currentUser, isNull);
    expect(find.textContaining('free forever'), findsOneWidget);
  });

  testWidgets('download my data shows the export', (tester) async {
    await openMore(
      tester,
      await testOverrides(
        prefs: {'onboarding.status': 'done'},
        auth: FakeAuthService(user: adult),
        accounts: adultWithProfile(),
      ),
    );
    await tester.tap(find.text('Settings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Download my data'));
    await tester.pumpAndSettle();
    expect(find.textContaining('"learners": 1'), findsOneWidget);
  });
}
