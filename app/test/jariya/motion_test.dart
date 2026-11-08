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

  testWidgets('Haptics.complete fires medium then light', (tester) async {
    final calls = <String>[];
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
    Haptics.complete();
    await tester.pump(const Duration(milliseconds: 150));
    expect(calls, ['HapticFeedbackType.mediumImpact', 'HapticFeedbackType.lightImpact']);
  });

  testWidgets('shimmer renders in motion and reduced motion', (tester) async {
    await tester.pumpWidget(_app(const SizedBox(height: 300, child: ShimmerList())));
    await tester.pump(const Duration(milliseconds: 300));
    expect(find.byType(ShimmerPlaceholder), findsNWidgets(4));
    await tester.pumpWidget(
      _app(const SizedBox(height: 300, child: ShimmerList(count: 2)), reduce: true),
    );
    expect(find.byType(ShimmerPlaceholder), findsNWidgets(2));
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
