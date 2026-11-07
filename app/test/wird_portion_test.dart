import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/today/domain/reading_estimate.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  test('WirdPortion.fromJson parses keys and done', () {
    final p = WirdPortion.fromJson({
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

  Future<ProviderContainer> container(FakeWirdRepository wird) async {
    final c = ProviderContainer(
      overrides: await testOverrides(
        auth: FakeAuthService(
          user: const AuthUser(id: 'u1', email: 'a@example.org'),
        ),
        accounts: adultWithProfile(),
        wird: wird,
      ),
    );
    addTearDown(c.dispose);
    c
      ..listen(meProvider, (_, _) {})
      ..listen(wirdControllerProvider, (_, _) {});
    await c.read(meProvider.future);
    await c.read(wirdControllerProvider.future);
    return c;
  }

  FakeWirdRepository fake() => FakeWirdRepository()
    ..settings = const WirdSettings(unit: WirdUnit.ayahs, amount: 3)
    ..portionKeys = ['2:1', '2:2', '2:3'];

  test('markDone updates optimistically, then takes the server state', () async {
    final c = await container(fake());
    final ctrl = c.read(wirdControllerProvider.notifier);
    final future = ctrl.markDone('2:2');
    final mid = c.read(wirdControllerProvider).value!.portion!;
    expect(mid.done, ['2:2']);
    expect(mid.remaining, 2);
    await future;
    final end = c.read(wirdControllerProvider).value!.portion!;
    expect(end.done, ['2:2']);
    expect(end.remaining, 2);
  });

  test('markDone restores the portion and rethrows on error', () async {
    final wird = fake()..failNext = Exception('boom');
    final c = await container(wird);
    final ctrl = c.read(wirdControllerProvider.notifier);
    await expectLater(ctrl.markDone('2:1'), throwsException);
    final p = c.read(wirdControllerProvider).value!.portion!;
    expect(p.done, isEmpty);
    expect(p.remaining, 3);
  });

  test('readingMinutes rounds up with a minimum of one', () {
    expect(readingMinutes(0), 1);
    expect(readingMinutes(40), 1);
    expect(readingMinutes(41), 2);
    expect(readingMinutes(200), 5);
  });
}
