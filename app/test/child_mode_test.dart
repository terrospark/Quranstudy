import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/router/app_router.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/lessons/ui/lesson_screen.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  const parent = AuthUser(id: 'u1', email: 'p@example.org');

  group('childModeRedirect', () {
    test('keeps a child profile inside child mode', () {
      expect(childModeRedirect(childMode: true, location: '/read'), '/kids');
      expect(childModeRedirect(childMode: true, location: '/more'), '/kids');
      expect(childModeRedirect(childMode: true, location: '/kids/listen'), isNull);
      expect(childModeRedirect(childMode: true, location: '/profiles'), isNull);
    });
    test('adults never land in child mode', () {
      expect(childModeRedirect(childMode: false, location: '/kids'), '/read');
      expect(childModeRedirect(childMode: false, location: '/read'), isNull);
    });
  });

  Future<void> pumpApp(WidgetTester tester, {FakeLessonRepository? lessons}) async {
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.resetPhysicalSize);
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'done', 'account.activeLearnerId': 'c1'},
      auth: FakeAuthService(user: parent),
      accounts: parentWithChild(),
      lessons: lessons,
    );
    await tester.pumpWidget(ProviderScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
  }

  testWidgets('child mode home has big tiles and no tab bar or settings', (tester) async {
    await pumpApp(tester);
    expect(find.text('Assalamu alaikum, Little star!'), findsOneWidget);
    expect(find.text('Listen'), findsOneWidget);
    expect(find.text('Learn letters'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);
    expect(find.text('Support Jariya'), findsNothing);
  });

  testWidgets('leaving child mode asks a grown-up question', (tester) async {
    await pumpApp(tester);
    await tester.tap(find.byTooltip('For parents'));
    await tester.pumpAndSettle();
    expect(find.byType(ParentGateDialog), findsOneWidget);
    await tester.enterText(find.byKey(const Key('parentGateAnswer')), '0');
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('Please try again'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(find.text('Profiles'), findsNothing);
  });

  testWidgets('a child completes a lesson and earns stars and a badge', (tester) async {
    final lessons = FakeLessonRepository();
    await pumpApp(tester, lessons: lessons);
    await tester.tap(find.text('Learn letters'));
    await tester.pumpAndSettle();
    expect(find.text('First letters'), findsOneWidget);
    await tester.tap(find.text('First letters'));
    await tester.pumpAndSettle();

    // Meet each letter. Audio slots are placeholders for now.
    expect(find.text('Audio coming soon'), findsOneWidget);
    for (var i = 0; i < 2; i++) {
      await tester.tap(find.text('Next'));
      await tester.pumpAndSettle();
    }
    await tester.tap(find.text('Practice'));
    await tester.pumpAndSettle();

    // Answer each question correctly.
    final names = {'Alif': 'a', 'Ba': 'b', 'Ta': 't'};
    for (var i = 0; i < 3; i++) {
      final prompt = tester.widget<Text>(find.textContaining('Which one is')).data!;
      final id = names.entries.firstWhere((e) => prompt.contains('“${e.key}”')).value;
      await tester.tap(find.byKey(Key('option_$id')));
      await tester.pumpAndSettle();
    }
    expect(find.text('Well done!'), findsOneWidget);
    expect(find.bySemanticsLabel('3 of 3 stars'), findsOneWidget);
    expect(find.text('New badge: First lesson'), findsOneWidget);
    expect(lessons.stars, {'letters.1': 3});
    expect(find.byType(LessonScreen), findsOneWidget);
  });
}
