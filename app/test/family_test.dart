import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

class _FailingFor extends FakeLessonRepository {
  _FailingFor(this.id);
  final String id;
  @override
  Future<LessonProgress> progress(String learnerId) async {
    if (learnerId == id) throw Exception('down');
    return await super.progress(learnerId);
  }
}

void main() {
  const parent = AuthUser(id: 'u1', email: 'p@example.org');

  FakeAccountRepository family() => parentWithChild()
    ..learners.insert(
      0,
      const Learner(
        id: 'l1',
        kind: 'self',
        nickname: 'Aisha',
        ageBand: AgeBand.adult,
        level: ReadingLevel.memorizing,
        goal: LearningGoal.memorize,
        childMode: false,
      ),
    );

  late ProviderContainer container;

  Future<void> pump(
    WidgetTester tester, {
    FakeAccountRepository? accounts,
    FakeLessonRepository? lessons,
    FakeDailyPortionRepository? dailyPortion,
    bool signedIn = true,
    String active = 'l1',
  }) async {
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.resetPhysicalSize);
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'done', 'account.activeLearnerId': active},
      auth: FakeAuthService(user: signedIn ? parent : null),
      accounts: accounts ?? family(),
      lessons: lessons,
      dailyPortion: dailyPortion,
    );
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    container = ProviderScope.containerOf(tester.element(find.byType(JariyaApp)));
    await tester.tap(find.text('Family'));
    await tester.pumpAndSettle();
  }

  testWidgets('shows each learner with stars and streak', (tester) async {
    final lessons = FakeLessonRepository()..stars.addAll({'a': 2, 'b': 1});
    final dailyPortion = FakeDailyPortionRepository()..days['2026-11-07'] = 5;
    await pump(tester, lessons: lessons, dailyPortion: dailyPortion);
    expect(find.text('Aisha'), findsOneWidget);
    expect(find.text('You'), findsOneWidget);
    expect(find.text('Little star'), findsOneWidget);
    expect(find.text('Child · Under 13'), findsOneWidget);
    expect(find.text('3 stars · 1-day streak'), findsNWidgets(2));
    expect(find.byIcon(Icons.check), findsOneWidget);
    expect(find.text('Learn to read'), findsOneWidget);
  });

  testWidgets('one failing summary does not break the other card', (tester) async {
    await pump(tester, lessons: _FailingFor('c1'));
    expect(find.text('Progress unavailable'), findsOneWidget);
    expect(find.text('0 stars · 0-day streak'), findsOneWidget);
  });

  testWidgets('tapping the active learner does nothing', (tester) async {
    await pump(tester);
    await tester.tap(find.text('Aisha'));
    await tester.pumpAndSettle();
    expect(container.read(activeLearnerIdProvider), 'l1');
    expect(find.text('Family'), findsWidgets);
    expect(find.text('Add a child'), findsOneWidget);
  });

  testWidgets('tapping the child card switches learner and enters child mode', (tester) async {
    await pump(tester);
    await tester.tap(find.text('Little star'));
    await tester.pumpAndSettle();
    expect(container.read(activeLearnerIdProvider), 'c1');
    expect(find.text('Letter of the day'), findsOneWidget);
  });

  testWidgets('Add a child asks the parent gate first', (tester) async {
    await pump(tester);
    await tester.tap(find.text('Add a child'));
    await tester.pumpAndSettle();
    expect(find.byType(ParentGateDialog), findsOneWidget);
  });

  testWidgets('Learn to read opens Learn', (tester) async {
    await pump(tester);
    await tester.tap(find.text('Learn to read'));
    await tester.pumpAndSettle();
    expect(find.text('First letters'), findsOneWidget);
    expect(find.text('Add a child'), findsNothing);
  });

  testWidgets('signed out shows the create card', (tester) async {
    await pump(tester, signedIn: false, accounts: FakeAccountRepository());
    expect(find.text('Create a family account'), findsOneWidget);
  });

  testWidgets("the active learner's streak updates after completing the daily portion", (
    tester,
  ) async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 2)
      ..portionKeys = ['1:1', '1:2'];
    await pump(tester, dailyPortion: dailyPortion);
    expect(find.text('0 stars · 0-day streak'), findsNWidgets(2));
    container.listen(dailyPortionControllerProvider, (_, _) {});
    await container.read(dailyPortionControllerProvider.future);
    final ctrl = container.read(dailyPortionControllerProvider.notifier);
    await ctrl.markDone('1:1');
    await ctrl.markDone('1:2');
    await tester.pumpAndSettle();
    expect(find.text('0 stars · 1-day streak'), findsOneWidget);
  });

  testWidgets('switching to another adult profile from Family lands on Today', (tester) async {
    final accounts = family()
      ..learners.add(
        const Learner(
          id: 'l2',
          kind: 'self',
          nickname: 'Bilal',
          ageBand: AgeBand.adult,
          level: ReadingLevel.readsFluently,
          goal: LearningGoal.dailyReading,
          childMode: false,
        ),
      );
    await pump(tester, accounts: accounts);
    await tester.tap(find.text('Bilal'));
    await tester.pumpAndSettle();
    expect(container.read(activeLearnerIdProvider), 'l2');
    expect(find.text('Assalamu alaikum'), findsOneWidget);
  });
}
