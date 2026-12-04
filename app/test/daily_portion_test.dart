import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/daily_portion/data/reminders.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/daily_portion/ui/daily_portion_screen.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  const signedIn = AuthUser(id: 'u1', email: 'a@example.org');

  Future<ProviderContainer> container({
    FakeDailyPortionRepository? dailyPortion,
    FakeReminderScheduler? reminders,
  }) async {
    final c = ProviderContainer(
      overrides: await testOverrides(
        auth: FakeAuthService(user: signedIn),
        accounts: adultWithProfile(),
        dailyPortion: dailyPortion,
        reminders: reminders,
      ),
    );
    addTearDown(c.dispose);
    // Riverpod pauses unlistened providers, so keep these alive for the test.
    c
      ..listen(meProvider, (_, _) {})
      ..listen(dailyPortionControllerProvider, (_, _) {});
    await c.read(meProvider.future); // the active learner comes from the account
    return c;
  }

  test(
    'saving a daily portion with a reminder schedules it on the device; turning it off cancels',
    () async {
      final reminders = FakeReminderScheduler();
      final c = await container(reminders: reminders);
      await c.read(dailyPortionControllerProvider.future);
      final ctrl = c.read(dailyPortionControllerProvider.notifier);

      await ctrl.saveSettings(
        const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 10, reminderTime: '05:30'),
      );
      expect(reminders.scheduled, {'l1': '05:30'});
      expect(c.read(dailyPortionControllerProvider).value!.settings!.amount, 10);

      await ctrl.saveSettings(const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 10));
      expect(reminders.scheduled, isEmpty);
    },
  );

  test('logging progress completes the day', () async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.pages, amount: 2);
    final c = await container(dailyPortion: dailyPortion);
    await c.read(dailyPortionControllerProvider.future);
    final ctrl = c.read(dailyPortionControllerProvider.notifier);
    await ctrl.log(1);
    expect(c.read(dailyPortionControllerProvider).value!.today.completed, isFalse);
    expect(c.read(dailyPortionControllerProvider).value!.progress, 0.5);
    await ctrl.log(1);
    expect(c.read(dailyPortionControllerProvider).value!.today.completed, isTrue);
    expect(dailyPortion.days, {'2026-11-07': 2});
  });

  test('reminder messages are gentle', () {
    for (final m in reminderMessages) {
      expect(m.toLowerCase(), isNot(anyOf(contains('fail'), contains('lost'), contains('broke'))));
    }
  });

  testWidgets('daily portion screen: set a portion, then log progress', (tester) async {
    final dailyPortion = FakeDailyPortionRepository();
    final overrides = await testOverrides(
      auth: FakeAuthService(user: signedIn),
      accounts: adultWithProfile(),
      dailyPortion: dailyPortion,
    );
    await tester.pumpWidget(wrap(const DailyPortionScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('Set a daily portion'), findsOneWidget);

    await tester.tap(find.text('Set my daily portion'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(dailyPortion.settings!.amount, 5);
    expect(find.text('0/5'), findsOneWidget);

    await tester.tap(find.text('+5 ayahs'));
    await tester.pumpAndSettle();
    expect(find.textContaining('MashaAllah'), findsOneWidget);
    expect(find.textContaining('Missing one day is forgiven'), findsOneWidget);
  });

  testWidgets('without a profile the daily portion screen invites the user to create one', (
    tester,
  ) async {
    final overrides = await testOverrides();
    await tester.pumpWidget(wrap(const DailyPortionScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('Create a profile'), findsOneWidget);
  });

  test('logging keeps the portion', () async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 3)
      ..portionKeys = ['2:1', '2:2', '2:3'];
    final c = await container(dailyPortion: dailyPortion);
    await c.read(dailyPortionControllerProvider.future);
    await c.read(dailyPortionControllerProvider.notifier).log(1);
    final state = c.read(dailyPortionControllerProvider).value!;
    expect(state.today.amountDone, 1);
    expect(state.portion?.keys, ['2:1', '2:2', '2:3']);
  });

  test('a done tap that does not complete the day does not refetch history', () async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 3)
      ..portionKeys = ['2:1', '2:2', '2:3'];
    final c = await container(dailyPortion: dailyPortion);
    await c.read(dailyPortionControllerProvider.future);
    c.listen(dailyPortionHistoryProvider, (_, _) {});
    await c.read(dailyPortionHistoryProvider.future);
    expect(dailyPortion.historyCalls, 1);
    await c.read(dailyPortionControllerProvider.notifier).markDone('2:1');
    await c.read(dailyPortionHistoryProvider.future);
    expect(dailyPortion.historyCalls, 1);
  });

  Future<void> pumpDailyPortionScreen(WidgetTester tester, List<Override> overrides) async {
    final router = GoRouter(
      initialLocation: '/daily-portion',
      routes: [
        GoRoute(path: '/daily-portion', builder: (_, _) => const DailyPortionScreen()),
        GoRoute(
          path: '/read/surah/:id',
          builder: (_, s) =>
              Text('reader ${s.pathParameters['id']} verse ${s.uri.queryParameters['verse']}'),
        ),
      ],
    );
    await tester.pumpWidget(
      jariyaScope(
        overrides: overrides,
        child: MaterialApp.router(
          routerConfig: router,
          theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('an ayahs daily portion shows the portion and Continue reading, not log buttons', (
    tester,
  ) async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 3)
      ..portionKeys = ['2:1', '2:2', '2:3']
      ..doneKeys.add('2:1');
    await pumpDailyPortionScreen(
      tester,
      await testOverrides(
        auth: FakeAuthService(user: signedIn),
        accounts: adultWithProfile(),
        dailyPortion: dailyPortion,
      ),
    );
    expect(find.text('1/3'), findsOneWidget);
    expect(find.text('2 ayat left'), findsOneWidget);
    expect(find.textContaining('+1'), findsNothing);
    expect(find.text('Undo 1'), findsNothing);
    await tester.tap(find.text('Continue reading'));
    await tester.pumpAndSettle();
    expect(find.text('reader 2 verse 2'), findsOneWidget);
  });

  testWidgets('a minutes daily portion keeps the log buttons', (tester) async {
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.minutes, amount: 10);
    await pumpDailyPortionScreen(
      tester,
      await testOverrides(
        auth: FakeAuthService(user: signedIn),
        accounts: adultWithProfile(),
        dailyPortion: dailyPortion,
      ),
    );
    expect(find.text('+5 minutes'), findsOneWidget);
    expect(find.text('Continue reading'), findsNothing);
  });
}
