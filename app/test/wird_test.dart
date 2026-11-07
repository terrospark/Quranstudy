import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/wird/data/reminders.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';
import 'package:jariya/features/wird/ui/wird_screen.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  const signedIn = AuthUser(id: 'u1', email: 'a@example.org');

  Future<ProviderContainer> container({
    FakeWirdRepository? wird,
    FakeReminderScheduler? reminders,
  }) async {
    final c = ProviderContainer(
      overrides: await testOverrides(
        auth: FakeAuthService(user: signedIn),
        accounts: adultWithProfile(),
        wird: wird,
        reminders: reminders,
      ),
    );
    addTearDown(c.dispose);
    // Riverpod pauses unlistened providers, so keep these alive for the test.
    c
      ..listen(meProvider, (_, _) {})
      ..listen(wirdControllerProvider, (_, _) {});
    await c.read(meProvider.future); // the active learner comes from the account
    return c;
  }

  test(
    'saving a wird with a reminder schedules it on the device; turning it off cancels',
    () async {
      final reminders = FakeReminderScheduler();
      final c = await container(reminders: reminders);
      await c.read(wirdControllerProvider.future);
      final ctrl = c.read(wirdControllerProvider.notifier);

      await ctrl.saveSettings(
        const WirdSettings(unit: WirdUnit.ayahs, amount: 10, reminderTime: '05:30'),
      );
      expect(reminders.scheduled, {'l1': '05:30'});
      expect(c.read(wirdControllerProvider).value!.settings!.amount, 10);

      await ctrl.saveSettings(const WirdSettings(unit: WirdUnit.ayahs, amount: 10));
      expect(reminders.scheduled, isEmpty);
    },
  );

  test('logging progress completes the day', () async {
    final wird = FakeWirdRepository()
      ..settings = const WirdSettings(unit: WirdUnit.pages, amount: 2);
    final c = await container(wird: wird);
    await c.read(wirdControllerProvider.future);
    final ctrl = c.read(wirdControllerProvider.notifier);
    await ctrl.log(1);
    expect(c.read(wirdControllerProvider).value!.today.completed, isFalse);
    expect(c.read(wirdControllerProvider).value!.progress, 0.5);
    await ctrl.log(1);
    expect(c.read(wirdControllerProvider).value!.today.completed, isTrue);
    expect(wird.days, {'2026-11-07': 2});
  });

  test('reminder messages are gentle', () {
    for (final m in reminderMessages) {
      expect(m.toLowerCase(), isNot(anyOf(contains('fail'), contains('lost'), contains('broke'))));
    }
  });

  testWidgets('wird screen: set a portion, then log progress', (tester) async {
    final wird = FakeWirdRepository();
    final overrides = await testOverrides(
      auth: FakeAuthService(user: signedIn),
      accounts: adultWithProfile(),
      wird: wird,
    );
    await tester.pumpWidget(wrap(const WirdScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('Set a daily portion'), findsOneWidget);

    await tester.tap(find.text('Set my wird'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(wird.settings!.amount, 5);
    expect(find.text('0/5'), findsOneWidget);

    await tester.tap(find.text('+5 ayahs'));
    await tester.pumpAndSettle();
    expect(find.textContaining('MashaAllah'), findsOneWidget);
    expect(find.textContaining('Missing one day is forgiven'), findsOneWidget);
  });

  testWidgets('without a profile the wird screen invites the user to create one', (tester) async {
    final overrides = await testOverrides();
    await tester.pumpWidget(wrap(const WirdScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('Create a profile'), findsOneWidget);
  });
}
