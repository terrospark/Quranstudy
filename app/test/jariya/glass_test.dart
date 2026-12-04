import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';

import '../helpers/test_app.dart';

Future<List<Override>> _overrides({bool effects = true, bool reduceGlass = false}) async =>
    (await testOverrides(prefs: {'jariya.effects.v2': effects, 'jariya.reduceGlass': reduceGlass}))
        .cast<Override>();

Future<void> _pumpSurface(
  WidgetTester tester, {
  bool effects = true,
  bool reduceGlass = false,
  bool highContrast = false,
  bool disableAnimations = false,
  bool sheen = false,
  JariyaTheme? theme,
}) async {
  final t = theme ?? jariyaPalette(JariyaFamily.noor, Brightness.dark);
  await tester.pumpWidget(
    jariyaScope(
      overrides: await _overrides(effects: effects, reduceGlass: reduceGlass),
      child: MaterialApp(
        theme: buildJariyaTheme(t),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(highContrast: highContrast, disableAnimations: disableAnimations),
          child: JariyaEffectsGate(child: child!),
        ),
        home: Scaffold(
          backgroundColor: t.bg,
          body: Center(
            child: GlassSurface(
              sheen: sheen,
              padding: const EdgeInsets.all(16),
              child: const Text('hi'),
            ),
          ),
        ),
      ),
    ),
  );
}

BoxDecoration _decoration(WidgetTester tester) {
  final boxes = tester.widgetList<DecoratedBox>(
    find.descendant(of: find.byType(GlassSurface), matching: find.byType(DecoratedBox)),
  );
  return boxes
      .map((b) => b.decoration)
      .whereType<BoxDecoration>()
      .firstWhere((d) => d.border != null);
}

Future<void> _loadFont(String family, List<String> files) async {
  final loader = FontLoader(family);
  for (final f in files) {
    final bytes = File('assets/fonts/$f').readAsBytesSync();
    loader.addFont(Future.value(ByteData.view(bytes.buffer)));
  }
  await loader.load();
}

void main() {
  final noor = jariyaPalette(JariyaFamily.noor, Brightness.dark);

  group('GlassSurface', () {
    testWidgets('glass on: BackdropFilter, gradient and edge border', (tester) async {
      await _pumpSurface(tester);
      expect(find.byType(BackdropFilter), findsOneWidget);
      final d = _decoration(tester);
      expect(d.color, isNull);
      expect((d.gradient! as LinearGradient).colors, [noor.glassTop, noor.glassBottom]);
      expect((d.border! as Border).top.color, noor.glassEdge);
    });

    for (final (name, args) in <(String, Map<String, bool>)>[
      ('reduceGlass', {'reduceGlass': true}),
      ('high contrast', {'highContrast': true}),
      ('reduced motion', {'disableAnimations': true}),
      ('low-end device', {'effects': false}),
    ]) {
      testWidgets(
        'falls back to the solid surface (glass over bg, never white in dark) under $name',
        (tester) async {
          await _pumpSurface(
            tester,
            reduceGlass: args['reduceGlass'] ?? false,
            highContrast: args['highContrast'] ?? false,
            disableAnimations: args['disableAnimations'] ?? false,
            effects: args['effects'] ?? true,
          );
          expect(find.byType(BackdropFilter), findsNothing);
          final d = _decoration(tester);
          expect(d.gradient, isNull);
          expect(d.color, noor.surface);
          expect(d.color!.computeLuminance(), lessThan(0.1));
          expect(d.color!.a, 1.0);
        },
      );
    }

    testWidgets('glass on paints the 1 px inner top highlight in glassHighlight', (tester) async {
      await _pumpSurface(tester);
      final paint = tester.widget<CustomPaint>(find.byKey(const ValueKey('glass-highlight')));
      final painter = paint.foregroundPainter! as GlassHighlightPainter;
      expect(painter.color, noor.glassHighlight);
      expect(painter.width, 1);
    });

    testWidgets('no inner highlight on the solid fallback', (tester) async {
      await _pumpSurface(tester, reduceGlass: true);
      expect(find.byKey(const ValueKey('glass-highlight')), findsNothing);
    });

    testWidgets('without live blur (web): no BackdropFilter, a near-opaque frosted fill', (
      tester,
    ) async {
      liveBlurSupported = false;
      addTearDown(() => liveBlurSupported = !kIsWeb);
      await _pumpSurface(tester);
      expect(find.byType(BackdropFilter), findsNothing);
      final d = _decoration(tester);
      expect(d.gradient, isNotNull);
      final top = (d.gradient! as LinearGradient).colors.first;
      // Opaque enough that text scrolling underneath doesn't show through.
      expect(top.a, greaterThanOrEqualTo(0.9));
      expect(Color.alphaBlend(top, noor.bg).computeLuminance(), lessThan(0.1));
      expect(find.byKey(const ValueKey('glass-highlight')), findsOneWidget);
    });

    testWidgets('sheen animates only when motion is on', (tester) async {
      await _pumpSurface(tester, sheen: true);
      expect(tester.hasRunningAnimations, isTrue);
      await tester.pump(const Duration(seconds: 1));
      await _pumpSurface(tester, sheen: true, disableAnimations: true);
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);
      await _pumpSurface(tester);
      await tester.pump();
      expect(tester.hasRunningAnimations, isFalse);
    });
  });

  group('effects precedence', () {
    // Each condition on its own turns effects off; with none, they stay on.
    Future<void> check(
      WidgetTester tester, {
      required bool expected,
      bool effects = true,
      bool reduceGlass = false,
      bool reducedMotion = false,
    }) async {
      tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(
        disableAnimations: reducedMotion,
      );
      addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
      await tester.pumpWidget(
        jariyaScope(
          overrides: await _overrides(effects: effects, reduceGlass: reduceGlass),
          child: const JariyaApp(),
        ),
      );
      await tester.pumpAndSettle();
      final ctx = tester.element(find.byType(Scaffold).first);
      expect(ctx.jariya.effects, expected);
    }

    testWidgets('all clear: on', (tester) => check(tester, expected: true));
    testWidgets(
      'reduced motion: off',
      (tester) => check(tester, expected: false, reducedMotion: true),
    );
    testWidgets('low-end: off', (tester) => check(tester, expected: false, effects: false));
    testWidgets('reduceGlass: off', (tester) => check(tester, expected: false, reduceGlass: true));

    for (final (label, expected, effects, reduceGlass, motion) in [
      ('clear', true, true, false, false),
      ('reduced motion', false, true, false, true),
      ('effects provider off', false, false, false, false),
      ('reduceGlass', false, true, true, false),
    ]) {
      testWidgets('glassOn: $label', (tester) async {
        bool? result;
        await tester.pumpWidget(
          jariyaScope(
            overrides: await _overrides(effects: effects, reduceGlass: reduceGlass),
            child: MaterialApp(
              theme: buildJariyaTheme(noor),
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(context).copyWith(disableAnimations: motion),
                child: JariyaEffectsGate(child: child!),
              ),
              home: Builder(
                builder: (context) {
                  result = glassOn(context);
                  return const SizedBox();
                },
              ),
            ),
          ),
        );
        expect(result, expected);
      });
    }

    testWidgets('glassOn is false under high contrast', (tester) async {
      bool? result;
      await tester.pumpWidget(
        jariyaScope(
          overrides: await _overrides(),
          child: MaterialApp(
            theme: buildJariyaTheme(noor),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(highContrast: true),
              child: JariyaEffectsGate(child: child!),
            ),
            home: Builder(
              builder: (context) {
                result = glassOn(context);
                return const SizedBox();
              },
            ),
          ),
        ),
      );
      expect(result, false);
    });
  });

  group('goldens', () {
    setUpAll(() async {
      await _loadFont('Inter', ['Inter-Regular.ttf', 'Inter-Medium.ttf', 'Inter-SemiBold.ttf']);
    });

    for (final family in JariyaFamily.values) {
      for (final b in Brightness.values) {
        testWidgets('card ${family.name} ${b.name}', (tester) async {
          tester.view.physicalSize = const Size(300, 160);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.reset);
          final t = jariyaPalette(family, b);
          await tester.pumpWidget(
            jariyaScope(
              overrides: await _overrides(),
              child: MaterialApp(
                debugShowCheckedModeBanner: false,
                theme: buildJariyaTheme(t),
                home: Scaffold(
                  backgroundColor: t.bg,
                  body: RepaintBoundary(
                    key: const ValueKey('shot'),
                    child: ColoredBox(
                      color: t.bg,
                      child: Center(
                        child: SizedBox(
                          width: 220,
                          height: 100,
                          child: GlassSurface(
                            padding: const EdgeInsets.all(16),
                            child: Text(
                              'Glass card',
                              style: TextStyle(color: t.ink, fontFamily: 'Inter'),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          );
          await expectLater(
            find.byKey(const ValueKey('shot')),
            matchesGoldenFile('goldens/glass_card_${family.name}_${b.name}.png'),
          );
        });
      }
    }
  });
}
