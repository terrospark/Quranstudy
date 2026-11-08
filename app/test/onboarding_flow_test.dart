import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/domain/account_models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

/// Scrolls the first scrollable until [finder] is built and visible, then taps it.
Future<void> tapVisible(WidgetTester tester, Finder finder) async {
  if (finder.evaluate().isEmpty) {
    await tester.scrollUntilVisible(finder, 200, scrollable: find.byType(Scrollable).last);
  }
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

void main() {
  Future<void> pumpApp(WidgetTester tester, List<Object> overrides) async {
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.resetPhysicalSize);
    await tester.pumpWidget(jariyaScope(overrides: overrides.cast(), child: const JariyaApp()));
    await tester.pumpAndSettle();
  }

  testWidgets('first launch shows the waqf welcome; "just read" goes to the reader', (
    tester,
  ) async {
    await pumpApp(tester, await testOverrides());
    expect(find.textContaining('free forever'), findsOneWidget);
    await tester.tap(find.text('Just read for now'));
    await tester.pumpAndSettle();
    expect(find.text('Read the Quran'), findsOneWidget);
  });

  testWidgets('a child cannot be set up without a parent handoff', (tester) async {
    await pumpApp(tester, await testOverrides());
    await tester.tap(find.text('Get started'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('A child under 13'));
    await tester.pumpAndSettle();
    expect(find.text('A parent needs to set this up'), findsOneWidget);
    await tester.tap(find.text("I'm the parent or guardian, continue"));
    await tester.pumpAndSettle();
    expect(find.textContaining('Where is your child'), findsOneWidget);
  });

  testWidgets('parent path: sign in, consent email, then child profile', (tester) async {
    final auth = FakeAuthService();
    final accounts = FakeAccountRepository();
    await pumpApp(tester, await testOverrides(auth: auth, accounts: accounts));

    await tester.tap(find.text('Get started'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('A child under 13'));
    await tester.pumpAndSettle();
    await tester.tap(find.text("I'm the parent or guardian, continue"));
    await tester.pumpAndSettle();
    await tester.tap(find.text(ReadingLevel.cannotRead.label));
    await tester.pumpAndSettle();
    await tester.tap(find.text(LearningGoal.learnToRead.label));
    await tester.pumpAndSettle();

    // Sign-up requires the parent attestation.
    expect(find.textContaining("this child's parent or legal guardian"), findsOneWidget);
    await tester.tap(find.text('I already have an account'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('email')), 'parent@example.org');
    await tester.enterText(find.byKey(const Key('password')), 'correct-horse');
    await tester.tap(find.widgetWithText(NoorButton, 'Sign in'));
    await tester.pumpAndSettle();

    // Account is created as a parent, then consent is requested.
    expect(accounts.account?.role, 'parent');
    expect(find.text('Parental consent'), findsOneWidget);
    await tapVisible(tester, find.text('Email me the consent link'));
    expect(accounts.consentEmails, 1);
    expect(find.textContaining('parent@example.org'), findsOneWidget);

    // Not yet confirmed: stays on the consent step.
    await tapVisible(tester, find.text("I've confirmed, continue"));
    await tester.scrollUntilVisible(
      find.textContaining('Not confirmed yet'),
      200,
      scrollable: find.byType(Scrollable).last,
    );
    expect(find.textContaining('Not confirmed yet'), findsOneWidget);

    // Parent clicks the email link, then continues.
    accounts.consent = ConsentStatus.confirmed;
    await tapVisible(tester, find.text("I've confirmed, continue"));
    expect(find.text("Your child's profile"), findsOneWidget);
    await tester.enterText(find.byKey(const Key('nickname')), 'Little star');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();

    expect(accounts.learners.single.nickname, 'Little star');
    expect(accounts.learners.single.childMode, isTrue);
    // The new child profile is active, so the app opens in child mode.
    expect(find.text('Letter of the day'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
  });

  testWidgets('adult path creates the account and own profile', (tester) async {
    final accounts = FakeAccountRepository();
    final auth = FakeAuthService(user: const AuthUserFixture().user);
    await pumpApp(tester, await testOverrides(auth: auth, accounts: accounts));
    await tester.tap(find.text('Get started'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Me (18 or older)'));
    await tester.pumpAndSettle();
    await tester.tap(find.text(ReadingLevel.memorizing.label));
    await tester.pumpAndSettle();
    await tester.tap(find.text(LearningGoal.memorize.label));
    await tester.pumpAndSettle();
    expect(accounts.account?.role, 'learner');
    await tester.enterText(find.byKey(const Key('nickname')), 'Aisha');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(accounts.learners.single.kind, 'self');
    // A new learner lands on Today.
    expect(find.text('Assalamu alaikum'), findsOneWidget);
  });
}
