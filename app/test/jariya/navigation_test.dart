import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/sidebar.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/home/home_shell.dart';
import 'package:jariya/features/today/ui/cards/learn_card.dart';
import 'package:jariya/features/wird/domain/wird_models.dart';

import '../helpers/fakes.dart';
import '../helpers/test_app.dart';

Future<void> _pumpApp(
  WidgetTester tester, {
  Size size = const Size(390, 844),
  bool signedIn = true,
  double textScale = 1,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
  final overrides = await testOverrides(
    prefs: {'onboarding.status': 'skipped'},
    auth: signedIn
        ? FakeAuthService(
            user: const AuthUser(id: 'u1', email: 'a@example.org'),
          )
        : null,
    accounts: signedIn ? adultWithProfile() : null,
    wird: FakeWirdRepository()
      ..settings = const WirdSettings(unit: WirdUnit.ayahs, amount: 5)
      ..portionKeys = const ['1:1', '1:2', '1:3', '1:4', '1:5'],
  );
  await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
  await tester.pumpAndSettle();
}

Finder _inBar(Finder f) => find.descendant(of: find.byType(TuckingTabBar), matching: f);

ProviderContainer _container(WidgetTester tester) =>
    ProviderScope.containerOf(tester.element(find.byType(HomeShell)));

void main() {
  testWidgets('phone shows the tab bar with four labels and no sidebar', (tester) async {
    await _pumpApp(tester);
    expect(find.byType(TuckingTabBar), findsOneWidget);
    expect(find.byType(JariyaSidebar), findsNothing);
    for (final l in ['Today', 'Read', 'Memorize', 'Family']) {
      expect(_inBar(find.text(l)), findsOneWidget);
    }
    expect(_inBar(find.text('Words')), findsNothing);
    for (final l in ['Today', 'Read', 'Memorize', 'Family']) {
      final size = tester.getSize(find.byKey(ValueKey('tab-$l')));
      expect(size.width, greaterThanOrEqualTo(44));
      expect(size.height, greaterThanOrEqualTo(44));
    }
  });

  testWidgets('scrolling down tucks the bar, scrolling up expands it', (tester) async {
    await _pumpApp(tester);
    await tester.drag(find.byType(ListView).first, const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(_container(tester).read(shellTuckedProvider), isTrue);
    expect(_inBar(find.text('Today')), findsOneWidget);
    expect(_inBar(find.text('Read')), findsNothing);
    expect(_inBar(find.text('Family')), findsNothing);
    expect(find.byKey(const ValueKey('tab-continue')), findsOneWidget);

    await tester.drag(find.byType(ListView).first, const Offset(0, 200));
    await tester.pumpAndSettle();
    expect(_container(tester).read(shellTuckedProvider), isFalse);
    expect(_inBar(find.text('Read')), findsOneWidget);
    expect(find.byKey(const ValueKey('tab-continue')), findsNothing);
  });

  testWidgets('tapping the tucked pill expands the bar', (tester) async {
    await _pumpApp(tester);
    await tester.drag(find.byType(ListView).first, const Offset(0, -300));
    await tester.pumpAndSettle();
    await tester.tap(_inBar(find.text('Today')));
    await tester.pumpAndSettle();
    expect(_container(tester).read(shellTuckedProvider), isFalse);
    expect(_inBar(find.text('Family')), findsOneWidget);
  });

  testWidgets('the continue button opens the wird reader position', (tester) async {
    await _pumpApp(tester);
    await tester.drag(find.byType(ListView).first, const Offset(0, -300));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('tab-continue')));
    await tester.pumpAndSettle();
    expect(find.byType(TuckingTabBar), findsNothing);
    expect(find.byTooltip('Close'), findsOneWidget);
  });

  testWidgets('the continue button is hidden when there is nothing to continue', (tester) async {
    await _pumpApp(tester, signedIn: false);
    await tester.tap(_inBar(find.text('Family')));
    await tester.pumpAndSettle();
    final bar = tester.widget<TuckingTabBar>(find.byType(TuckingTabBar));
    expect(bar.onContinue, isNull);
  });

  testWidgets('Haptics.select fires on tab change', (tester) async {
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
    await _pumpApp(tester);
    await tester.tap(_inBar(find.text('Memorize')));
    await tester.pumpAndSettle();
    expect(calls, contains('HapticFeedbackType.selectionClick'));
  });

  testWidgets('tablet shows the sidebar and no tab bar', (tester) async {
    await _pumpApp(tester, size: const Size(820, 1180));
    expect(find.byType(JariyaSidebar), findsOneWidget);
    expect(find.byType(TuckingTabBar), findsNothing);
    await tester.tap(
      find.descendant(of: find.byType(JariyaSidebar), matching: find.text('Family')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Family'), findsWidgets);
  });

  testWidgets('resizing from phone to tablet keeps the current branch', (tester) async {
    await _pumpApp(tester);
    await tester.tap(_inBar(find.text('Memorize')));
    await tester.pumpAndSettle();
    expect(find.text('Your Quran sky'), findsOneWidget);
    tester.view.physicalSize = const Size(820, 1180);
    await tester.pumpAndSettle();
    expect(find.byType(JariyaSidebar), findsOneWidget);
    expect(find.text('Your Quran sky'), findsOneWidget);
    final sel = tester.widget<JariyaSidebar>(find.byType(JariyaSidebar));
    expect(sel.items[sel.index].label, 'Memorize');
  });

  testWidgets('the reader hides navigation and back returns to Read', (tester) async {
    await _pumpApp(tester, signedIn: false);
    await tester.tap(find.text('Al-Fatihah'));
    await tester.pumpAndSettle();
    expect(find.byType(TuckingTabBar), findsNothing);
    expect(find.byType(JariyaSidebar), findsNothing);
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(find.byType(TuckingTabBar), findsOneWidget);
    expect(find.text('Al-Fatihah'), findsOneWidget);
    final bar = tester.widget<TuckingTabBar>(find.byType(TuckingTabBar));
    expect(bar.items[bar.index].label, 'Read');
  });

  testWidgets('text scale 1.6 does not overflow the tab bar', (tester) async {
    await _pumpApp(tester, textScale: 1.6);
    expect(tester.takeException(), isNull);
    await tester.drag(find.byType(ListView).first, const Offset(0, -300));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('the last Today item clears the expanded bar', (tester) async {
    await _pumpApp(tester);
    await tester.drag(find.byType(ListView).first, const Offset(0, -3000));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).first, const Offset(0, 4));
    await tester.pumpAndSettle();
    expect(find.byType(LearnCard), findsOneWidget);
    expect(
      tester.getRect(find.byType(LearnCard)).bottom,
      lessThanOrEqualTo(844 - kTabBarHeight - 12),
    );
  });
}
