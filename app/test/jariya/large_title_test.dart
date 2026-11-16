import 'dart:io';

import 'package:flutter/cupertino.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/large_title.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';

import '../helpers/test_app.dart';

Future<void> _pump(
  WidgetTester tester, {
  String title = 'Read the Quran',
  double textScale = 1,
  Size size = const Size(390, 844),
  double statusBar = 0,
}) async {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    jariyaScope(
      overrides: await testOverrides(),
      child: MaterialApp(
        theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
        scrollBehavior: const JariyaScrollBehavior(),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            textScaler: TextScaler.linear(textScale),
            padding: EdgeInsets.only(top: statusBar),
          ),
          child: child!,
        ),
        home: LargeTitleScaffold(
          title: title,
          actions: const [Icon(Icons.person, key: ValueKey('action'))],
          slivers: [
            SliverList.builder(
              itemCount: 60,
              itemBuilder: (_, i) => SizedBox(height: 56, child: Text('row $i')),
            ),
          ],
        ),
      ),
    ),
  );
  await tester.pump();
}

void main() {
  testWidgets('large title at offset 0, glass bar with small title after 80px', (tester) async {
    await _pump(tester);
    expect(find.byType(GlassSurface), findsNothing);
    final large = tester.widget<Text>(find.text('Read the Quran'));
    expect(large.style!.fontSize, 32);
    expect(large.style!.fontWeight, FontWeight.w600);

    await tester.drag(find.byType(CustomScrollView), const Offset(0, -80));
    await tester.pumpAndSettle();
    final bar = tester.widget<GlassSurface>(find.byType(GlassSurface));
    expect(bar.strength, GlassStrength.bar);
    final sizes = tester
        .widgetList<Text>(find.text('Read the Quran'))
        .map((t) => t.style!.fontSize);
    expect(sizes, contains(17));
    expect(find.byKey(const ValueKey('action')), findsOneWidget);

    await tester.drag(find.byType(CustomScrollView), const Offset(0, 400));
    await tester.pumpAndSettle();
    expect(find.byType(GlassSurface), findsNothing);
    expect(tester.widget<Text>(find.text('Read the Quran')).style!.fontSize, 32);
  });

  // The variant sets the platform override and resets it before the invariant check
  // (an addTearDown reset runs too late for that check).
  testWidgets(
    'collapses on macOS, where the primary controller is not inherited by default',
    variant: TargetPlatformVariant.only(TargetPlatform.macOS),
    (tester) async {
      await _pump(tester);
      expect(find.byKey(const ValueKey('large-title-bar')), findsNothing);
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -300));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('large-title-bar')), findsOneWidget);
      final sizes = tester
          .widgetList<Text>(find.text('Read the Quran'))
          .map((t) => t.style!.fontSize);
      expect(sizes, contains(17));
    },
  );

  testWidgets('iOS uses Cupertino transitions and bouncing scroll', (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    final theme = buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark));
    final b = theme.pageTransitionsTheme.builders;
    expect(b[TargetPlatform.iOS], isA<CupertinoPageTransitionsBuilder>());
    expect(b[TargetPlatform.macOS], isA<CupertinoPageTransitionsBuilder>());
    expect(b[TargetPlatform.android], isA<PredictiveBackPageTransitionsBuilder>());

    await tester.pumpWidget(
      MaterialApp(
        scrollBehavior: const JariyaScrollBehavior(),
        home: ListView(children: const [SizedBox(height: 2000)]),
      ),
    );
    final state = tester.state<ScrollableState>(find.byType(Scrollable));
    expect('${state.position.physics}', contains('BouncingScrollPhysics'));
    debugDefaultTargetPlatformOverride = null;
  });

  testWidgets('android scrolls with clamping physics', (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    await tester.pumpWidget(
      MaterialApp(
        scrollBehavior: const JariyaScrollBehavior(),
        home: ListView(children: const [SizedBox(height: 2000)]),
      ),
    );
    final state = tester.state<ScrollableState>(find.byType(Scrollable));
    expect('${state.position.physics}', contains('ClampingScrollPhysics'));
    debugDefaultTargetPlatformOverride = null;
  });

  testWidgets('large title wraps at text scale 1.6 without overflow', (tester) async {
    await _pump(
      tester,
      title: 'A considerably long screen title that must wrap',
      textScale: 1.6,
      size: const Size(320, 640),
    );
    expect(tester.takeException(), isNull);
    expect(find.text('A considerably long screen title that must wrap'), findsOneWidget);
    expect(
      tester.getSize(find.text('A considerably long screen title that must wrap')).height,
      greaterThan(32 * 1.6 * 1.5),
    );
  });

  testWidgets('iOS status-bar tap scrolls the primary controller back to the top', (tester) async {
    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    await _pump(tester, statusBar: 47);
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -400));
    await tester.pumpAndSettle();
    final pos = tester.state<ScrollableState>(find.byType(Scrollable).first).position;
    expect(pos.pixels, greaterThan(100));
    // The iOS embedder reports a status-bar tap through this binding callback.
    tester.state<ScaffoldState>(find.byType(Scaffold)).handleStatusBarTap();
    await tester.pumpAndSettle();
    expect(pos.pixels, 0);
    debugDefaultTargetPlatformOverride = null;
  });

  test('Android manifest opts in to predictive back', () {
    final manifest = File('android/app/src/main/AndroidManifest.xml').readAsStringSync();
    expect(manifest, contains('android:enableOnBackInvokedCallback="true"'));
  });
}
