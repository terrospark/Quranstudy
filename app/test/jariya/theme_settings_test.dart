import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/theme_settings.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/info/info_screens.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../helpers/test_app.dart';

void main() {
  test('defaults are noor / system / false and setters persist', () async {
    SharedPreferences.setMockInitialValues({});
    final p = await SharedPreferences.getInstance();
    final c = ProviderContainer(overrides: [sharedPreferencesProvider.overrideWithValue(p)]);
    addTearDown(c.dispose);
    final s = c.read(themeSettingsProvider);
    expect(s.family, JariyaFamily.noor);
    expect(s.appearance, Appearance.system);
    expect(s.reduceGlass, false);

    c.read(themeSettingsProvider.notifier)
      ..setFamily(JariyaFamily.nightGold)
      ..setAppearance(Appearance.dark)
      ..setReduceGlass(true);

    final c2 = ProviderContainer(overrides: [sharedPreferencesProvider.overrideWithValue(p)]);
    addTearDown(c2.dispose);
    final r = c2.read(themeSettingsProvider);
    expect(r.family, JariyaFamily.nightGold);
    expect(r.appearance, Appearance.dark);
    expect(r.reduceGlass, true);
    expect(p.getString('jariya.theme'), isNotNull);
    expect(p.getString('jariya.appearance'), 'dark');
    expect(p.getBool('jariya.reduceGlass'), true);
  });

  testWidgets('system appearance follows platform brightness live', (tester) async {
    tester.platformDispatcher.platformBrightnessTestValue = Brightness.light;
    addTearDown(tester.platformDispatcher.clearPlatformBrightnessTestValue);
    await tester.pumpWidget(
      jariyaScope(overrides: (await testOverrides()).cast(), child: const JariyaApp()),
    );
    await tester.pumpAndSettle();
    BuildContext ctx() => tester.element(find.byType(Scaffold).first);
    expect(ctx().jariya.bg, const Color(0xFFF4F6F9));
    expect(Theme.of(ctx()).extension<JariyaTheme>(), isNotNull);

    tester.platformDispatcher.platformBrightnessTestValue = Brightness.dark;
    await tester.pumpAndSettle();
    expect(ctx().jariya.bg, const Color(0xFF0A0C10));
  });

  testWidgets('status bar and nav bar follow the appearance', (tester) async {
    await tester.pumpWidget(
      jariyaScope(
        overrides: (await testOverrides(prefs: {'jariya.appearance': 'light'})).cast(),
        child: const JariyaApp(),
      ),
    );
    await tester.pumpAndSettle();
    var style = SystemChrome.latestStyle!;
    expect(style.statusBarColor, Colors.transparent);
    expect(style.statusBarIconBrightness, Brightness.dark);
    expect(style.statusBarBrightness, Brightness.light);
    expect(style.systemNavigationBarColor, const Color(0xFFF4F6F9));
    expect(style.systemNavigationBarIconBrightness, Brightness.dark);

    final ctx = tester.element(find.byType(Scaffold).first);
    ProviderScope.containerOf(ctx).read(themeSettingsProvider.notifier)
      ..setFamily(JariyaFamily.nightGold)
      ..setAppearance(Appearance.dark);
    await tester.pumpAndSettle();
    style = SystemChrome.latestStyle!;
    expect(style.statusBarColor, Colors.transparent);
    expect(style.statusBarIconBrightness, Brightness.light);
    expect(style.statusBarBrightness, Brightness.dark);
    expect(style.systemNavigationBarColor, const Color(0xFF0B1020));
    expect(style.systemNavigationBarIconBrightness, Brightness.light);
  });

  test('app bars use the same overlay style as the app', () {
    for (final family in JariyaFamily.values) {
      for (final b in Brightness.values) {
        final t = jariyaPalette(family, b);
        final style = buildJariyaTheme(t).appBarTheme.systemOverlayStyle!;
        expect(style, jariyaOverlayStyle(t));
        expect(
          style.statusBarIconBrightness,
          b == Brightness.dark ? Brightness.light : Brightness.dark,
        );
        expect(style.systemNavigationBarColor, t.bg);
      }
    }
  });

  testWidgets('settings screen exposes theme rows and updates the provider', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    addTearDown(tester.view.resetPhysicalSize);
    final overrides = (await testOverrides()).cast<Override>();
    await tester.pumpWidget(wrap(const SettingsScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('Theme'), findsOneWidget);
    expect(find.text('Noor'), findsOneWidget);
    expect(find.text('Night & Gold'), findsOneWidget);
    expect(find.text('Appearance'), findsOneWidget);
    for (final t in ['System', 'Light', 'Dark']) {
      expect(find.text(t), findsOneWidget);
    }
    expect(find.widgetWithText(SwitchListTile, 'Reduce glass effects'), findsOneWidget);

    await tester.tap(find.text('Night & Gold'));
    await tester.pumpAndSettle();
    final container = ProviderScope.containerOf(tester.element(find.byType(SettingsScreen)));
    expect(container.read(themeSettingsProvider).family, JariyaFamily.nightGold);
    await tester.tap(find.text('Dark'));
    await tester.pumpAndSettle();
    expect(container.read(themeSettingsProvider).appearance, Appearance.dark);
    await tester.tap(find.byType(SwitchListTile));
    await tester.pumpAndSettle();
    expect(container.read(themeSettingsProvider).reduceGlass, true);
  });
}
