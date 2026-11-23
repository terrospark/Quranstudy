import 'dart:async';
import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/large_title.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/jariya/sheets.dart';
import 'package:jariya/core/jariya/sidebar.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/home/home_shell.dart';

import '../helpers/test_app.dart';

/// Spec §11 goldens: tab bar expanded and tucked, sidebar expanded and collapsed,
/// large title expanded and collapsed, and the phone sheet, in all four variants.

Future<void> _loadFont(String family, List<String> paths) async {
  final loader = FontLoader(family);
  for (final p in paths) {
    final bytes = File(p).readAsBytesSync();
    loader.addFont(Future.value(ByteData.view(bytes.buffer)));
  }
  await loader.load();
}

/// The Material icon font from the Flutter SDK, so icons render as glyphs.
String? _materialIcons() {
  final roots = [
    Platform.environment['FLUTTER_ROOT'],
    // flutter_tester lives in <root>/bin/cache/artifacts/engine/<platform>/.
    File(Platform.resolvedExecutable).parent.parent.parent.parent.parent.parent.path,
  ];
  for (final root in roots.whereType<String>()) {
    final f = File('$root/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (f.existsSync()) return f.path;
  }
  return null;
}

const ValueKey<String> _shot = ValueKey('shot');

Future<void> _pump(
  WidgetTester tester,
  JariyaTheme t, {
  required Size size,
  required Widget home,
}) async {
  tester.view
    ..physicalSize = size
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    jariyaScope(
      overrides: await testOverrides(),
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: buildJariyaTheme(t),
        builder: (context, child) => RepaintBoundary(key: _shot, child: child),
        home: home,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

/// A little content behind floating glass, so the blur has something to show.
Widget _backdrop(JariyaTheme t, Widget child) => Scaffold(
  backgroundColor: t.bg,
  body: Stack(
    children: [
      Positioned.fill(
        child: OverflowBox(
          alignment: Alignment.topCenter,
          maxHeight: double.infinity,
          child: Column(
            children: [
              for (var i = 0; i < 12; i++)
                Container(
                  height: 24,
                  margin: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  color: i.isEven ? t.accent.withValues(alpha: 0.5) : t.soft.withValues(alpha: 0.3),
                ),
            ],
          ),
        ),
      ),
      child,
    ],
  ),
);

void main() {
  setUpAll(() async {
    const fonts = 'assets/fonts';
    await _loadFont('Inter', [
      '$fonts/Inter-Regular.ttf',
      '$fonts/Inter-Medium.ttf',
      '$fonts/Inter-SemiBold.ttf',
    ]);
    await _loadFont('Sora', ['$fonts/Sora-SemiBold.ttf']);
    final icons = _materialIcons();
    if (icons != null) await _loadFont('MaterialIcons', [icons]);
  });

  for (final family in JariyaFamily.values) {
    for (final b in Brightness.values) {
      final name = '${family.name}_${b.name}';
      final t = jariyaPalette(family, b);

      for (final tucked in [false, true]) {
        testWidgets('tab bar ${tucked ? 'tucked' : 'expanded'} $name', (tester) async {
          await _pump(
            tester,
            t,
            size: const Size(390, 140),
            home: _backdrop(
              t,
              Align(
                alignment: Alignment.bottomCenter,
                child: TuckingTabBar(
                  items: HomeShell.destinations,
                  index: 0,
                  tucked: tucked,
                  onSelect: (_) {},
                  onContinue: () {},
                ),
              ),
            ),
          );
          await expectLater(
            find.byKey(_shot),
            matchesGoldenFile('goldens/tab_bar_${tucked ? 'tucked' : 'expanded'}_$name.png'),
          );
        });
      }

      for (final collapsed in [false, true]) {
        testWidgets('sidebar ${collapsed ? 'collapsed' : 'expanded'} $name', (tester) async {
          await _pump(
            tester,
            t,
            size: const Size(320, 420),
            home: _backdrop(
              t,
              Align(
                alignment: Alignment.centerLeft,
                child: JariyaSidebar(items: HomeShell.destinations, index: 1, onSelect: (_) {}),
              ),
            ),
          );
          if (collapsed) {
            await tester.tap(find.byTooltip('Collapse sidebar'));
            await tester.pumpAndSettle();
          }
          await expectLater(
            find.byKey(_shot),
            matchesGoldenFile('goldens/sidebar_${collapsed ? 'collapsed' : 'expanded'}_$name.png'),
          );
        });
      }

      for (final collapsed in [false, true]) {
        testWidgets('large title ${collapsed ? 'collapsed' : 'expanded'} $name', (tester) async {
          await _pump(
            tester,
            t,
            size: const Size(390, 300),
            home: LargeTitleScaffold(
              title: 'Read the Quran',
              slivers: [
                SliverList.builder(
                  itemCount: 30,
                  itemBuilder: (_, i) => SizedBox(
                    height: 48,
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      child: Text(
                        'Row $i',
                        style: TextStyle(fontFamily: 'Inter', color: t.ink),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          );
          if (collapsed) {
            await tester.drag(find.byType(CustomScrollView), const Offset(0, -120));
            await tester.pumpAndSettle();
            expect(find.byKey(const ValueKey('large-title-bar')), findsOneWidget);
          }
          await expectLater(
            find.byKey(_shot),
            matchesGoldenFile(
              'goldens/large_title_${collapsed ? 'collapsed' : 'expanded'}_$name.png',
            ),
          );
        });
      }

      testWidgets('phone sheet $name', (tester) async {
        await _pump(
          tester,
          t,
          size: const Size(390, 600),
          home: _backdrop(t, const SizedBox.shrink()),
        );
        unawaited(
          showJariyaSheet<void>(
            tester.element(find.byType(Scaffold)),
            title: 'Daily portion',
            builder: (context) => Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Text(
                'How much would you like to read each day?',
                style: TextStyle(fontFamily: 'Inter', fontSize: 16, color: context.jariya.soft),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        await expectLater(find.byKey(_shot), matchesGoldenFile('goldens/sheet_phone_$name.png'));
      });
    }
  }
}
