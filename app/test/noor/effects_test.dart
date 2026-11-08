import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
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
    expect(prefs.getBool('jariya.effects.v2'), isNull);
  });

  test('a decision saved by an older build is ignored and the device is re-sampled', () async {
    final (c, prefs) = await _make({'noor.effects': false});
    expect(c.read(effectsEnabledProvider), isTrue);
    expect(c.read(effectsEnabledProvider.notifier).needsSample, isTrue);
  });

  test('slow frames turn effects off and persist', () async {
    final (c, prefs) = await _make();
    c.read(effectsEnabledProvider.notifier).reportFrameTimes(_sample(25));
    expect(c.read(effectsEnabledProvider), isFalse);
    expect(prefs.getBool('jariya.effects.v2'), isFalse);
  });

  test('fast frames keep effects on', () async {
    final (c, prefs) = await _make();
    c.read(effectsEnabledProvider.notifier).reportFrameTimes(_sample(12));
    expect(c.read(effectsEnabledProvider), isTrue);
    expect(prefs.getBool('jariya.effects.v2'), isTrue);
  });

  test('persisted decision is restored', () async {
    final (c, _) = await _make({'jariya.effects.v2': false});
    expect(c.read(effectsEnabledProvider), isFalse);
  });

  testWidgets('reduced motion disables effects', (tester) async {
    final (c, _) = await _make();
    late bool on;
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: c,
        child: MaterialApp(
          theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(disableAnimations: true),
            child: JariyaEffectsGate(child: child!),
          ),
          home: Builder(
            builder: (context) {
              on = glassOn(context);
              return const SizedBox();
            },
          ),
        ),
      ),
    );
    expect(on, isFalse);
  });
}
