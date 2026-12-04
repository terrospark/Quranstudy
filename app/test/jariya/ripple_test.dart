import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/ripple.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/today/ui/today_screen.dart';

import '../helpers/fakes.dart';
import '../helpers/test_app.dart';

Widget _app(
  Widget child, {
  JariyaFamily family = JariyaFamily.noor,
  Brightness b = Brightness.dark,
  bool reduce = false,
}) => MaterialApp(
  theme: buildJariyaTheme(jariyaPalette(family, b)),
  builder: (context, c) => MediaQuery(
    data: MediaQuery.of(context).copyWith(disableAnimations: reduce),
    child: c!,
  ),
  home: Scaffold(body: Center(child: child)),
);

RipplePainter _painter(WidgetTester tester) => tester
    .widgetList<CustomPaint>(
      find.descendant(of: find.byType(RippleStreak), matching: find.byType(CustomPaint)),
    )
    .map((p) => p.painter)
    .whereType<RipplePainter>()
    .single;

List<String> _haptics(WidgetTester tester) {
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
  return calls;
}

void main() {
  group('RippleStreak', () {
    testWidgets('paints one ring per day, capped at 7', (tester) async {
      await tester.pumpWidget(_app(const RippleStreak(days: 3)));
      expect(_painter(tester).rings.length, 3);
      await tester.pumpWidget(_app(const RippleStreak(days: 12)));
      expect(_painter(tester).rings.length, 7);
      await tester.pumpWidget(_app(const RippleStreak(days: 0)));
      expect(_painter(tester).rings, isEmpty);
    });

    testWidgets('rings grow to 47% and fade 0.9 -> 0.3 outward', (tester) async {
      await tester.pumpWidget(_app(const RippleStreak(days: 7)));
      final r = _painter(tester).rings;
      expect(r.first.opacity, closeTo(0.9, 1e-9));
      expect(r.last.opacity, closeTo(0.3, 1e-9));
      expect(r.last.radius, closeTo(0.47, 1e-9));
      for (var i = 1; i < r.length; i++) {
        expect(r[i].radius, greaterThan(r[i - 1].radius));
        expect(r[i].opacity, lessThan(r[i - 1].opacity));
      }
    });

    testWidgets('celebrate fires Haptics.complete exactly once and adds a ring', (tester) async {
      final calls = _haptics(tester);
      await tester.pumpWidget(_app(const RippleStreak(days: 3)));
      await tester.pumpWidget(_app(const RippleStreak(days: 3, celebrate: true)));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      expect(_painter(tester).rings.length, 4);
      // Rebuilds with celebrate still on do not repeat it.
      await tester.pumpWidget(_app(const RippleStreak(days: 3, celebrate: true)));
      await tester.pump(const Duration(seconds: 2));
      await tester.pump(const Duration(milliseconds: 200));
      expect(calls.where((c) => c == 'HapticFeedbackType.mediumImpact').length, 1);
      expect(_painter(tester).rings.length, 3);
    });

    testWidgets('static when motion is off', (tester) async {
      await tester.pumpWidget(_app(const RippleStreak(days: 3), reduce: true));
      await tester.pumpWidget(_app(const RippleStreak(days: 3, celebrate: true), reduce: true));
      await tester.pump(const Duration(milliseconds: 100));
      expect(_painter(tester).rings.length, 3);
      await tester.pump(const Duration(milliseconds: 200));
    });
  });

  testWidgets('RippleLoader loops and is static without motion', (tester) async {
    await tester.pumpWidget(_app(const RippleLoader()));
    expect(tester.hasRunningAnimations, isTrue);
    await tester.pumpWidget(_app(const RippleLoader(), reduce: true));
    await tester.pump();
    expect(tester.hasRunningAnimations, isFalse);
  });

  group('RippleRefresh', () {
    Widget list(Future<void> Function() onRefresh) => _app(
      RippleRefresh(
        onRefresh: onRefresh,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          children: const [SizedBox(height: 200, child: Text('row'))],
        ),
      ),
    );

    testWidgets('calls onRefresh after pulling past the threshold', (tester) async {
      final calls = _haptics(tester);
      var n = 0;
      await tester.pumpWidget(list(() async => n++));
      await tester.fling(find.text('row'), const Offset(0, 300), 1000);
      await tester.pump();
      await tester.pumpAndSettle();
      expect(n, 1);
      expect(calls, contains('HapticFeedbackType.selectionClick'));
    });

    Widget tall(Future<void> Function() onRefresh, ScrollPhysics physics, ScrollController? c) =>
        _app(
          RippleRefresh(
            onRefresh: onRefresh,
            child: ListView(
              controller: c,
              physics: physics,
              children: const [SizedBox(height: 2000, child: Text('row'))],
            ),
          ),
        );

    testWidgets('clamping physics: pull at the top refreshes', (tester) async {
      var n = 0;
      await tester.pumpWidget(
        tall(
          () async => n++,
          const AlwaysScrollableScrollPhysics(parent: ClampingScrollPhysics()),
          null,
        ),
      );
      final g = await tester.startGesture(const Offset(100, 200));
      for (var i = 0; i < 6; i++) {
        await g.moveBy(const Offset(0, 30));
        await tester.pump();
      }
      await g.up();
      await tester.pumpAndSettle();
      expect(n, 1);
    });

    testWidgets('a fling at the top does not refresh', (tester) async {
      var n = 0;
      await tester.pumpWidget(tall(() async => n++, const AlwaysScrollableScrollPhysics(), null));
      await tester.fling(find.text('row'), const Offset(0, -300), 2000);
      await tester.pumpAndSettle();
      expect(n, 0);
    });

    testWidgets('a drag that starts mid-list does not refresh', (tester) async {
      var n = 0;
      final c = ScrollController(initialScrollOffset: 100);
      addTearDown(c.dispose);
      await tester.pumpWidget(
        tall(
          () async => n++,
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
          c,
        ),
      );
      final g = await tester.startGesture(const Offset(100, 200));
      for (var i = 0; i < 12; i++) {
        await g.moveBy(const Offset(0, 30));
        await tester.pump();
      }
      await g.up();
      await tester.pumpAndSettle();
      expect(n, 0);
    });

    testWidgets('bouncing: trigger fires on release, before the settle', (tester) async {
      var n = 0;
      await tester.pumpWidget(
        tall(
          () async => n++,
          const AlwaysScrollableScrollPhysics(parent: BouncingScrollPhysics()),
          null,
        ),
      );
      final g = await tester.startGesture(const Offset(100, 200));
      for (var i = 0; i < 12; i++) {
        await g.moveBy(const Offset(0, 30));
        await tester.pump();
      }
      expect(n, 0);
      await g.up();
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 16));
      expect(n, 1);
      await tester.pumpAndSettle();
    });

    testWidgets('an onRefresh that throws leaves the widget usable', (tester) async {
      var n = 0;
      await tester.pumpWidget(
        list(() async {
          n++;
          throw Exception('down');
        }),
      );
      await tester.fling(find.text('row'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNotNull);
      expect(find.byType(RippleLoader), findsNothing);
      await tester.fling(find.text('row'), const Offset(0, 300), 1000);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNotNull);
      expect(n, 2);
    });

    testWidgets('a short pull does not refresh', (tester) async {
      var n = 0;
      await tester.pumpWidget(list(() async => n++));
      final g = await tester.startGesture(tester.getCenter(find.text('row')));
      await g.moveBy(const Offset(0, 30));
      await tester.pump();
      await g.moveBy(const Offset(0, 20));
      await tester.pump();
      expect(find.byKey(const ValueKey('ripple-pull')), findsOneWidget);
      await g.up();
      await tester.pumpAndSettle();
      expect(n, 0);
    });

    testWidgets('ripples while refreshing until the future completes', (tester) async {
      final done = Completer<void>();
      await tester.pumpWidget(list(() => done.future));
      await tester.fling(find.text('row'), const Offset(0, 300), 1000);
      await tester.pump(const Duration(milliseconds: 500));
      expect(find.byType(RippleLoader), findsOneWidget);
      done.complete();
      await tester.pump();
      await tester.pump();
      expect(find.byType(RippleLoader), findsNothing);
    });
  });

  group('daily portion completion', () {
    Future<(ProviderContainer, FakeDailyPortionRepository)> pump(
      WidgetTester tester, {
      bool covered = false,
    }) async {
      tester.view.physicalSize = const Size(780, 3000);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.reset);
      final dailyPortion = FakeDailyPortionRepository()
        ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 2)
        ..portionKeys = ['1:1', '1:2'];
      final overrides = [
        ...await testOverrides(
          prefs: {'onboarding.status': 'skipped'},
          auth: FakeAuthService(
            user: const AuthUser(id: 'u1', email: 'a@example.org'),
          ),
          accounts: adultWithProfile(),
          dailyPortion: dailyPortion,
        ),
      ];
      final router = GoRouter(
        initialLocation: '/today',
        routes: [
          GoRoute(path: '/today', builder: (_, _) => const TodayScreen()),
          GoRoute(
            path: '/reader',
            builder: (_, _) => const Scaffold(body: Text('reader')),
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
      if (covered) {
        unawaited0(router.push('/reader'));
        await tester.pumpAndSettle();
        _router = router;
      }
      return (
        ProviderScope.containerOf(tester.element(find.byType(TodayScreen, skipOffstage: false))),
        dailyPortion,
      );
    }

    testWidgets('finishing the daily portion makes the streak card celebrate once', (tester) async {
      final calls = _haptics(tester);
      final (c, _) = await pump(tester);
      final ctrl = c.read(dailyPortionControllerProvider.notifier);
      await ctrl.markDone('1:1');
      await tester.pumpAndSettle();
      expect(calls.where((x) => x == 'HapticFeedbackType.mediumImpact'), isEmpty);
      await ctrl.markDone('1:2');
      await tester.pumpAndSettle();
      expect(calls.where((x) => x == 'HapticFeedbackType.mediumImpact').length, 1);
    });

    testWidgets('completing after the controller rebuilt still works and celebrates once', (
      tester,
    ) async {
      final calls = _haptics(tester);
      final (c, _) = await pump(tester);
      c.invalidate(dailyPortionControllerProvider);
      await tester.pumpAndSettle();
      final ctrl = c.read(dailyPortionControllerProvider.notifier);
      await ctrl.markDone('1:1');
      await ctrl.markDone('1:2');
      await tester.pumpAndSettle();
      expect(c.read(dailyPortionControllerProvider).value!.portion!.remaining, 0);
      expect(calls.where((x) => x == 'HapticFeedbackType.mediumImpact').length, 1);
    });

    testWidgets('a completion behind the reader plays when Today is seen again', (tester) async {
      final calls = _haptics(tester);
      final (c, _) = await pump(tester, covered: true);
      final ctrl = c.read(dailyPortionControllerProvider.notifier);
      await ctrl.markDone('1:1');
      await ctrl.markDone('1:2');
      await tester.pumpAndSettle();
      expect(calls.where((x) => x == 'HapticFeedbackType.mediumImpact'), isEmpty);
      expect(ctrl.pendingCelebration, isTrue);
      _router!.pop();
      await tester.pumpAndSettle();
      expect(calls.where((x) => x == 'HapticFeedbackType.mediumImpact').length, 1);
      expect(ctrl.pendingCelebration, isFalse);
    });
  });

  group('goldens', () {
    for (final family in JariyaFamily.values) {
      for (final b in Brightness.values) {
        testWidgets('RippleStreak days 5 ${family.name} ${b.name}', (tester) async {
          tester.view.physicalSize = const Size(200, 200);
          tester.view.devicePixelRatio = 1;
          addTearDown(tester.view.reset);
          final t = jariyaPalette(family, b);
          await tester.pumpWidget(
            MaterialApp(
              debugShowCheckedModeBanner: false,
              theme: buildJariyaTheme(t),
              home: Scaffold(
                backgroundColor: t.bg,
                body: Center(
                  child: RepaintBoundary(
                    key: const ValueKey('shot'),
                    child: ColoredBox(color: t.bg, child: const RippleStreak(days: 5, size: 160)),
                  ),
                ),
              ),
            ),
          );
          await expectLater(
            find.byKey(const ValueKey('shot')),
            matchesGoldenFile('goldens/ripple_streak_${family.name}_${b.name}.png'),
          );
        });
      }
    }
  });
}

late GoRouter? _router;
void unawaited0(Future<Object?> f) {}
