import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/noor/effects.dart';
import 'package:jariya/core/providers.dart';
import 'package:shared_preferences/shared_preferences.dart';

Future<(ProviderContainer, SharedPreferences)> _make([
  Map<String, Object> initial = const {},
]) async {
  SharedPreferences.setMockInitialValues(initial);
  final prefs = await SharedPreferences.getInstance();
  final c = ProviderContainer(overrides: [sharedPreferencesProvider.overrideWithValue(prefs)]);
  addTearDown(c.dispose);
  c.listen(effectsEnabledProvider, (_, _) {});
  return (c, prefs);
}

List<Duration> _sample(int ms) => List.filled(60, Duration(milliseconds: ms));

void main() {
  test('fresh prefs: effects on, undecided', () async {
    final (c, prefs) = await _make();
    expect(c.read(effectsEnabledProvider), isTrue);
    expect(prefs.getBool('noor.effects'), isNull);
  });

  test('slow frames turn effects off and persist', () async {
    final (c, prefs) = await _make();
    c.read(effectsEnabledProvider.notifier).reportFrameTimes(_sample(25));
    expect(c.read(effectsEnabledProvider), isFalse);
    expect(prefs.getBool('noor.effects'), isFalse);
  });

  test('fast frames keep effects on', () async {
    final (c, prefs) = await _make();
    c.read(effectsEnabledProvider.notifier).reportFrameTimes(_sample(12));
    expect(c.read(effectsEnabledProvider), isTrue);
    expect(prefs.getBool('noor.effects'), isTrue);
  });

  test('persisted decision is restored', () async {
    final (c, _) = await _make({'noor.effects': false});
    expect(c.read(effectsEnabledProvider), isFalse);
  });

  testWidgets('reduced motion disables effects', (tester) async {
    final (c, _) = await _make();
    late bool on;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: c,
        child: MediaQuery(
          data: const MediaQueryData(disableAnimations: true),
          child: Consumer(
            builder: (context, ref, _) {
              on = effectsOn(context, ref);
              return const SizedBox();
            },
          ),
        ),
      ),
    );
    expect(on, isFalse);
  });
}
