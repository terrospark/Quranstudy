import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/haptics.dart';
import 'package:jariya/core/jariya/hero_morph.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/motion.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/rolling_number.dart';
import 'package:jariya/core/jariya/shimmer.dart';

Widget _app(Widget child, {bool reduce = false}) => MaterialApp(
  theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.light)),
  builder: (context, c) => MediaQuery(
    data: MediaQuery.of(context).copyWith(disableAnimations: reduce),
    child: c!,
  ),
  home: Scaffold(body: Center(child: child)),
);

void main() {
  test('spring and fade tokens', () {
    expect(JariyaSprings.snappy.stiffness, 520);
    expect(JariyaSprings.snappy.damping, 38);
    expect(JariyaSprings.smooth.stiffness, 320);
    expect(JariyaSprings.smooth.damping, 30);
    expect(JariyaSprings.gentle.stiffness, 180);
    expect(JariyaSprings.gentle.damping, 24);
    expect(jariyaFade, const Duration(milliseconds: 200));
  });

  testWidgets('HeroMorph builds a Hero only with motion', (tester) async {
    await tester.pumpWidget(_app(const HeroMorph(tag: 'a', child: Text('x'))));
    expect(find.byType(Hero), findsOneWidget);
    await tester.pumpWidget(_app(const HeroMorph(tag: 'a', child: Text('x')), reduce: true));
    expect(find.byType(Hero), findsNothing);
    expect(find.text('x'), findsOneWidget);
  });

  group('RollingNumber', () {
    testWidgets('shows old and new mid-transition, new after settling', (tester) async {
      Widget w(String s) => _app(RollingNumber(text: s));
      await tester.pumpWidget(w('1'));
      await tester.pumpWidget(w('2'));
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('1'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
      await tester.pumpAndSettle();
      expect(find.text('1'), findsNothing);
      expect(find.text('2'), findsOneWidget);
    });

    testWidgets('only the new value with reduced motion', (tester) async {
      Widget w(String s) => _app(RollingNumber(text: s), reduce: true);
      await tester.pumpWidget(w('1'));
      await tester.pumpWidget(w('2'));
      expect(find.text('1'), findsNothing);
      expect(find.text('2'), findsOneWidget);
    });
  });

  group('Haptics', () {
    late List<String> calls;
    void capture(WidgetTester tester) {
      calls = <String>[];
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (
        call,
      ) async {
        if (call.method == 'HapticFeedback.vibrate') calls.add(call.arguments as String);
        return null;
      });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
          SystemChannels.platform,
          null,
        ),
      );
    }

    testWidgets('complete fires medium, then light only after 120 ms', (tester) async {
      capture(tester);
      Haptics.complete();
      await tester.pump(const Duration(milliseconds: 60));
      expect(calls, ['HapticFeedbackType.mediumImpact']);
      await tester.pump(const Duration(milliseconds: 80));
      expect(calls, ['HapticFeedbackType.mediumImpact', 'HapticFeedbackType.lightImpact']);
    });

    testWidgets('each semantic maps to its platform call', (tester) async {
      capture(tester);
      final cases = <void Function(), String>{
        Haptics.select: 'HapticFeedbackType.selectionClick',
        Haptics.tick: 'HapticFeedbackType.lightImpact',
        Haptics.reveal: 'HapticFeedbackType.lightImpact',
        Haptics.refresh: 'HapticFeedbackType.selectionClick',
        Haptics.warn: 'HapticFeedbackType.heavyImpact',
      };
      for (final e in cases.entries) {
        calls.clear();
        e.key();
        await tester.pump();
        expect(calls, [e.value]);
      }
    });
  });

  group('ShimmerPlaceholder', () {
    testWidgets('animates with motion, static under disableAnimations', (tester) async {
      await tester.pumpWidget(_app(const ShimmerPlaceholder(width: 100)));
      await tester.pump(const Duration(milliseconds: 100));
      expect(tester.hasRunningAnimations, isTrue);
      await tester.pumpWidget(_app(const ShimmerPlaceholder(width: 100), reduce: true));
      await tester.pumpAndSettle();
      expect(tester.hasRunningAnimations, isFalse);
    });

    testWidgets('list renders count rows', (tester) async {
      await tester.pumpWidget(_app(const SizedBox(height: 300, child: ShimmerList())));
      expect(find.byType(ShimmerPlaceholder), findsNWidgets(4));
    });

    for (final family in JariyaFamily.values) {
      for (final b in Brightness.values) {
        testWidgets('base reads on bg: ${family.name} ${b.name}', (tester) async {
          final t = jariyaPalette(family, b);
          await tester.pumpWidget(
            MaterialApp(
              theme: buildJariyaTheme(t),
              builder: (context, c) => MediaQuery(
                data: MediaQuery.of(context).copyWith(disableAnimations: true),
                child: c!,
              ),
              home: const Scaffold(body: Center(child: ShimmerPlaceholder(width: 100))),
            ),
          );
          final box = tester.widget<DecoratedBox>(
            find.descendant(
              of: find.byType(ShimmerPlaceholder),
              matching: find.byType(DecoratedBox),
            ),
          );
          final base = (box.decoration as BoxDecoration).color!;
          final over = Color.alphaBlend(base, t.bg);
          double dist(Color x, Color y) =>
              (x.r - y.r).abs() + (x.g - y.g).abs() + (x.b - y.b).abs();
          expect(dist(over, t.bg), greaterThan(0.06));
          if (b == Brightness.dark) {
            expect(base, isNot(const Color(0xFFFFFFFF)));
            expect(over.computeLuminance(), lessThan(0.5));
          }
        });
      }
    }
  });

  test('no CircularProgressIndicator remains under lib/', () {
    final hits = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((f) => f.path.endsWith('.dart'))
        .where((f) => f.readAsStringSync().contains('CircularProgressIndicator'))
        .map((f) => f.path)
        .toList();
    expect(hits, isEmpty);
  });
}
