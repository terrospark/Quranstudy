import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/long_press_preview.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/sheets.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/daily_portion/ui/daily_portion_screen.dart';
import 'package:jariya/features/home/home_shell.dart';

import '../helpers/fakes.dart';
import '../helpers/test_app.dart';

Future<void> _pumpApp(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  final overrides = await testOverrides(
    prefs: {'onboarding.status': 'skipped'},
    auth: FakeAuthService(
      user: const AuthUser(id: 'u1', email: 'a@example.org'),
    ),
    accounts: adultWithProfile(),
  );
  await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
  await tester.pumpAndSettle();
}

Future<void> _open(WidgetTester tester, {bool fullHeight = false, String? title}) async {
  final context = tester.element(find.byType(HomeShell));
  unawaited(
    showJariyaSheet<void>(
      context,
      fullHeight: fullHeight,
      title: title,
      builder: (_) => const SizedBox(height: 1500, child: Text('sheet body')),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('phone sheet shows a grabber and covers the tab bar', (tester) async {
    await _pumpApp(tester, const Size(390, 844));
    expect(find.byKey(const ValueKey('tab-Read')).hitTestable(), findsOneWidget);
    await _open(tester, title: 'Hello');
    expect(find.text('sheet body'), findsOneWidget);
    expect(find.text('Hello'), findsOneWidget);
    expect(find.byKey(const ValueKey('sheet-grabber')), findsOneWidget);
    expect(find.byKey(const ValueKey('side-panel')), findsNothing);
    expect(find.byType(TuckingTabBar), findsOneWidget);
    expect(find.byKey(const ValueKey('tab-Read')).hitTestable(), findsNothing);
    // Half height by default.
    final h = tester.getSize(find.byKey(const ValueKey('jariya-sheet'))).height;
    expect(h, lessThanOrEqualTo(844 * 0.5 + 0.5));
    // Dragging the grabber up expands to full.
    await tester.drag(find.byKey(const ValueKey('sheet-grabber')), const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(tester.getSize(find.byKey(const ValueKey('jariya-sheet'))).height, greaterThan(h));
    // Dragging down returns to half height, then tapping outside dismisses.
    await tester.drag(find.byKey(const ValueKey('sheet-grabber')), const Offset(0, 300));
    await tester.pumpAndSettle();
    expect(tester.getSize(find.byKey(const ValueKey('jariya-sheet'))).height, h);
    await tester.tapAt(const Offset(195, 5));
    await tester.pumpAndSettle();
    expect(find.text('sheet body'), findsNothing);
  });

  testWidgets('wide screens get a 420 dp right side panel that swipes away', (tester) async {
    await _pumpApp(tester, const Size(820, 1180));
    await _open(tester);
    final panel = find.byKey(const ValueKey('side-panel'));
    expect(panel, findsOneWidget);
    expect(tester.getSize(panel).width, 420);
    expect(tester.getTopRight(panel).dx, 820);
    expect(tester.getSize(panel).height, 1180);
    expect(find.byKey(const ValueKey('sheet-grabber')), findsNothing);
    await tester.fling(panel, const Offset(400, 0), 1500);
    await tester.pumpAndSettle();
    expect(find.text('sheet body'), findsNothing);
  });

  testWidgets('tapping the dimmed area closes the side panel', (tester) async {
    await _pumpApp(tester, const Size(820, 1180));
    await _open(tester);
    await tester.tapAt(const Offset(100, 600));
    await tester.pumpAndSettle();
    expect(find.text('sheet body'), findsNothing);
  });

  testWidgets('dragging the body down at half height dismisses', (tester) async {
    await _pumpApp(tester, const Size(390, 844));
    await _open(tester);
    await tester.drag(find.text('sheet body'), const Offset(0, 200));
    await tester.pumpAndSettle();
    expect(find.text('sheet body'), findsNothing);
  });

  testWidgets('dragging the body up expands, then down collapses', (tester) async {
    await _pumpApp(tester, const Size(390, 844));
    await _open(tester);
    final sheet = find.byKey(const ValueKey('jariya-sheet'));
    final half = tester.getSize(sheet).height;
    await tester.drag(find.text('sheet body'), const Offset(0, -200));
    await tester.pumpAndSettle();
    expect(tester.getSize(sheet).height, greaterThan(half));
    await tester.drag(find.text('sheet body'), const Offset(0, 200));
    await tester.pumpAndSettle();
    expect(tester.getSize(sheet).height, half);
    expect(find.text('sheet body'), findsOneWidget);
  });

  testWidgets('tapping the grabber toggles height; it has semantics', (tester) async {
    final handle = tester.ensureSemantics();
    await _pumpApp(tester, const Size(390, 844));
    await _open(tester);
    final sheet = find.byKey(const ValueKey('jariya-sheet'));
    final grabber = find.byKey(const ValueKey('sheet-grabber'));
    final half = tester.getSize(sheet).height;
    expect(find.bySemanticsLabel('Expand sheet'), findsOneWidget);
    await tester.tap(grabber);
    await tester.pumpAndSettle();
    expect(tester.getSize(sheet).height, greaterThan(half));
    expect(find.bySemanticsLabel('Collapse sheet'), findsOneWidget);
    await tester.tap(grabber);
    await tester.pumpAndSettle();
    expect(tester.getSize(sheet).height, half);
    handle.dispose();
  });

  testWidgets('daily portion setup sheet stays reachable on a small phone at 1.6x text', (
    tester,
  ) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.6;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await _pumpApp(tester, const Size(375, 667));
    final context = tester.element(find.byType(HomeShell));
    unawaited(showDailyPortionSetup(context, null));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.scrollUntilVisible(
      find.text('Save'),
      100,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.text('Save'));
    await tester.pump();
    expect(tester.takeException(), isNull);
  });

  group('home indicator', () {
    Future<void> pumpWithInset(WidgetTester tester) async {
      tester.view.padding = const FakeViewPadding(bottom: 34);
      addTearDown(tester.view.resetPadding);
      await _pumpApp(tester, const Size(390, 844));
    }

    testWidgets('phone sheet content clears the bottom safe area', (tester) async {
      await pumpWithInset(tester);
      unawaited(
        showJariyaSheet<void>(
          tester.element(find.byType(HomeShell)),
          builder: (_) => const SizedBox(height: 60, child: Text('bottom row')),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.getBottomLeft(find.text('bottom row')).dy, lessThanOrEqualTo(844 - 34));
      // The glass still reaches the screen edge.
      expect(tester.getBottomLeft(find.byKey(const ValueKey('jariya-sheet'))).dy, 844);
    });

    testWidgets('a sheet that already uses SafeArea is not padded twice', (tester) async {
      await pumpWithInset(tester);
      unawaited(
        showJariyaSheet<void>(
          tester.element(find.byType(HomeShell)),
          builder: (_) => const SafeArea(child: SizedBox(key: ValueKey('safe'), height: 60)),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.getBottomLeft(find.byKey(const ValueKey('safe'))).dy, 844 - 34);
    });

    testWidgets('daily portion setup Save clears the home indicator', (tester) async {
      await pumpWithInset(tester);
      unawaited(showDailyPortionSetup(tester.element(find.byType(HomeShell)), null));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Save'),
        100,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.pumpAndSettle();
      expect(tester.getRect(find.text('Save')).bottom, lessThanOrEqualTo(844 - 34));
    });
  });

  group('LongPressPreview', () {
    Future<void> pump(
      WidgetTester tester, {
      required VoidCallback onTap,
      bool reduced = false,
    }) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        jariyaScope(
          overrides: await testOverrides(),
          child: MaterialApp(
            theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context).copyWith(disableAnimations: reduced),
              child: child!,
            ),
            home: Scaffold(
              body: Center(
                child: LongPressPreview(
                  preview: const Text('big preview'),
                  actions: [
                    PreviewAction(icon: Icons.star, label: 'Star it', onTap: onTap),
                    PreviewAction(
                      icon: Icons.delete,
                      label: 'Remove',
                      onTap: () {},
                      destructive: true,
                    ),
                  ],
                  child: const Text('the child'),
                ),
              ),
            ),
          ),
        ),
      );
    }

    testWidgets('long-press shows actions; tapping one runs it and closes', (tester) async {
      var ran = 0;
      await pump(tester, onTap: () => ran++);
      expect(find.text('Star it'), findsNothing);
      await tester.longPress(find.text('the child'));
      await tester.pumpAndSettle();
      expect(find.text('big preview'), findsOneWidget);
      expect(find.text('Star it'), findsOneWidget);
      expect(find.text('Remove'), findsOneWidget);
      await tester.tap(find.text('Star it'));
      await tester.pumpAndSettle();
      expect(ran, 1);
      expect(find.text('Star it'), findsNothing);
      expect(find.text('big preview'), findsNothing);
    });

    testWidgets('tapping the dim background closes without running', (tester) async {
      var ran = 0;
      await pump(tester, onTap: () => ran++);
      await tester.longPress(find.text('the child'));
      await tester.pumpAndSettle();
      await tester.tapAt(const Offset(5, 5));
      await tester.pumpAndSettle();
      expect(ran, 0);
      expect(find.text('Star it'), findsNothing);
    });

    testWidgets('actions are exposed as custom semantics actions on the child', (tester) async {
      final handle = tester.ensureSemantics();
      var ran = 0;
      await pump(tester, onTap: () => ran++);
      final node = tester.getSemantics(find.text('the child'));
      final ids = node.getSemanticsData().customSemanticsActionIds ?? const <int>[];
      const star = CustomSemanticsAction(label: 'Star it');
      const remove = CustomSemanticsAction(label: 'Remove');
      expect(
        ids,
        containsAll([
          CustomSemanticsAction.getIdentifier(star),
          CustomSemanticsAction.getIdentifier(remove),
        ]),
      );
      node.owner!.performAction(
        node.id,
        SemanticsAction.customAction,
        CustomSemanticsAction.getIdentifier(star),
      );
      await tester.pumpAndSettle();
      expect(ran, 1);
      handle.dispose();
    });

    testWidgets('reduced motion still opens the preview', (tester) async {
      await pump(tester, onTap: () {}, reduced: true);
      await tester.longPress(find.text('the child'));
      await tester.pumpAndSettle();
      expect(find.text('Star it'), findsOneWidget);
    });
  });
}
