import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/today/domain/reading_estimate.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  test('DailyPortionSlice.fromJson parses keys and done', () {
    final p = DailyPortionSlice.fromJson({
      'from': '2:1',
      'to': '2:3',
      'keys': ['2:1', '2:2', '2:3'],
      'total': 3,
      'done': ['2:1'],
      'remaining': 2,
    });
    expect(p.keys, ['2:1', '2:2', '2:3']);
    expect(p.contains('2:2'), isTrue);
    expect(p.contains('3:1'), isFalse);
    expect(p.isDone('2:1'), isTrue);
    expect(p.isDone('2:2'), isFalse);
    expect(p.remaining, 2);
  });

  Future<ProviderContainer> container(FakeDailyPortionRepository dailyPortion) async {
    final c = ProviderContainer(
      overrides: await testOverrides(
        auth: FakeAuthService(
          user: const AuthUser(id: 'u1', email: 'a@example.org'),
        ),
        accounts: adultWithProfile(),
        dailyPortion: dailyPortion,
      ),
    );
    addTearDown(c.dispose);
    c
      ..listen(meProvider, (_, _) {})
      ..listen(dailyPortionControllerProvider, (_, _) {});
    await c.read(meProvider.future);
    await c.read(dailyPortionControllerProvider.future);
    return c;
  }

  FakeDailyPortionRepository fake() => FakeDailyPortionRepository()
    ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 3)
    ..portionKeys = ['2:1', '2:2', '2:3'];

  test('markDone updates optimistically, then takes the server state', () async {
    final c = await container(fake());
    final ctrl = c.read(dailyPortionControllerProvider.notifier);
    final future = ctrl.markDone('2:2');
    final mid = c.read(dailyPortionControllerProvider).value!.portion!;
    expect(mid.done, ['2:2']);
    expect(mid.remaining, 2);
    await future;
    final end = c.read(dailyPortionControllerProvider).value!.portion!;
    expect(end.done, ['2:2']);
    expect(end.remaining, 2);
  });

  test('markDone restores the portion and rethrows on error', () async {
    final dailyPortion = fake()..failNext = Exception('boom');
    final c = await container(dailyPortion);
    final ctrl = c.read(dailyPortionControllerProvider.notifier);
    await expectLater(ctrl.markDone('2:1'), throwsException);
    final p = c.read(dailyPortionControllerProvider).value!.portion!;
    expect(p.done, isEmpty);
    expect(p.remaining, 3);
  });

  test('readingMinutes rounds up with a minimum of one', () {
    expect(readingMinutes(0), 1);
    expect(readingMinutes(40), 1);
    expect(readingMinutes(41), 2);
    expect(readingMinutes(200), 5);
  });

  testWidgets('done-tap flow: Today, reader, tap every ayah, back on Today the day is done', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.reset);
    final dailyPortion = FakeDailyPortionRepository()
      ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 3)
      ..portionKeys = ['1:1', '1:2', '1:3'];
    final overrides = await testOverrides(
      prefs: {'onboarding.status': 'done'},
      auth: FakeAuthService(
        user: const AuthUser(id: 'u1', email: 'a@example.org'),
      ),
      accounts: adultWithProfile(),
      dailyPortion: dailyPortion,
    );
    await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    expect(find.text('0-day streak'), findsOneWidget);

    await tester.tap(find.text('Continue reading'));
    await tester.pumpAndSettle();
    for (var i = 0; i < 3; i++) {
      final pending = find.byTooltip('Mark ayah done');
      if (pending.evaluate().isEmpty) {
        await tester.scrollUntilVisible(pending, 200, scrollable: find.byType(Scrollable).last);
      }
      await tester.tap(pending.first);
      await tester.pumpAndSettle();
    }
    expect(find.byTooltip('Mark ayah done'), findsNothing);
    expect(dailyPortion.doneKeys, ['1:1', '1:2', '1:3']);

    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(find.text("Today's daily portion is done"), findsOneWidget);
    expect(find.text('1-day streak'), findsOneWidget);
  });
}
