import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/noor/widgets.dart';

final JariyaTheme _noor = jariyaPalette(JariyaFamily.noor, Brightness.dark);

Future<void> _loadFont(String family, List<String> files, {String dir = 'assets/fonts'}) async {
  final loader = FontLoader(family);
  for (final f in files) {
    final bytes = File('$dir/$f').readAsBytesSync();
    loader.addFont(Future.value(ByteData.view(bytes.buffer)));
  }
  await loader.load();
}

Future<void> _pump(WidgetTester tester, Widget child, {double height = 200}) async {
  tester.view.physicalSize = Size(390, height);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
      home: Scaffold(
        backgroundColor: _noor.bg,
        body: RepaintBoundary(
          key: const ValueKey('shot'),
          child: ColoredBox(
            color: _noor.bg,
            child: Center(child: child),
          ),
        ),
      ),
    ),
  );
}

Future<void> _golden(WidgetTester tester, String name) =>
    expectLater(find.byKey(const ValueKey('shot')), matchesGoldenFile('goldens/$name.png'));

void main() {
  setUpAll(() async {
    await _loadFont('Sora', ['Sora-SemiBold.ttf']);
    await _loadFont('Inter', ['Inter-Regular.ttf', 'Inter-Medium.ttf', 'Inter-SemiBold.ttf']);
    await _loadFont('NotoKufiArabic', ['NotoKufiArabic-Regular.ttf']);
    // Material icon glyphs come from the Flutter SDK (not an app asset).
    final sdk = Platform.environment['FLUTTER_ROOT'] ?? '/opt/flutter';
    await _loadFont('MaterialIcons', [
      'MaterialIcons-Regular.otf',
    ], dir: '$sdk/bin/cache/artifacts/material_fonts');
  });

  group('logic', () {
    test('streakRings clamps to 0..12', () {
      expect(streakRings(0), 0);
      expect(streakRings(5), 5);
      expect(streakRings(40), 12);
      expect(streakRings(-3), 0);
    });

    testWidgets('ProgressRing exposes semantics label', (tester) async {
      final handle = tester.ensureSemantics();
      await _pump(tester, const ProgressRing(value: 2 / 7, label: '2/7'));
      expect(find.bySemanticsLabel('2/7 done'), findsOneWidget);
      handle.dispose();
    });

    testWidgets('StreakPattern exposes semantics label', (tester) async {
      final handle = tester.ensureSemantics();
      await _pump(tester, const StreakPattern(days: 9));
      expect(find.bySemanticsLabel('9-day streak'), findsOneWidget);
      handle.dispose();
    });

    testWidgets('primary NoorButton is white; null onPressed is not tappable', (tester) async {
      var taps = 0;
      await _pump(tester, NoorButton(label: 'Go', onPressed: () => taps++));
      final box = tester.widget<Ink>(
        find.descendant(of: find.byType(NoorButton), matching: find.byType(Ink)),
      );
      expect((box.decoration! as BoxDecoration).color, _noor.buttonFill);
      await tester.tap(find.text('Go'));
      expect(taps, 1);

      await _pump(tester, const NoorButton(label: 'Off', onPressed: null));
      final inkWell = tester.widget<InkWell>(
        find.descendant(of: find.byType(NoorButton), matching: find.byType(InkWell)),
      );
      expect(inkWell.onTap, isNull);
    });

    testWidgets('NoorNavBar calls onSelect(2)', (tester) async {
      int? got;
      await _pump(tester, _nav(0, (i) => got = i));
      await tester.tap(find.byTooltip('Memorize'));
      expect(got, 2);
    });
  });

  group('touch targets >= 44', () {
    void expectBig(Size s) {
      expect(s.width, greaterThanOrEqualTo(44));
      expect(s.height, greaterThanOrEqualTo(44));
    }

    testWidgets('button, chip, nav items, pill items, card', (tester) async {
      await _pump(tester, NoorButton(label: 'Go', expand: false, onPressed: () {}));
      expectBig(tester.getSize(find.byType(NoorButton)));

      await _pump(tester, NoorChip(label: 'A', onTap: () {}));
      expectBig(tester.getSize(find.byType(NoorChip)));

      await _pump(tester, _nav(0, (_) {}));
      for (final t in ['Today', 'Read', 'Memorize', 'Family']) {
        expectBig(tester.getSize(find.byKey(ValueKey('nav-$t'))));
      }

      await _pump(tester, _pill());
      for (var i = 0; i < 3; i++) {
        expectBig(tester.getSize(find.byKey(ValueKey('pill-$i'))));
      }

      await _pump(tester, NoorCard(onTap: () {}, child: const SizedBox(height: 10, width: 10)));
      expectBig(tester.getSize(find.byType(NoorCard)));
    });
  });

  group('goldens', () {
    testWidgets('noor_card', (tester) async {
      await _pump(
        tester,
        const Padding(
          padding: EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              NoorCard(child: Text('Plain glass card')),
              SizedBox(height: 16),
              NoorCard(glow: true, child: Text('Glow card')),
            ],
          ),
        ),
        height: 220,
      );
      await _golden(tester, 'noor_card');
    });

    testWidgets('noor_button', (tester) async {
      await _pump(
        tester,
        Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              NoorButton(label: 'Continue', icon: Icons.play_arrow, onPressed: () {}),
              const SizedBox(height: 8),
              NoorButton(
                label: 'Review',
                kind: NoorButtonKind.secondary,
                trailingIcon: Icons.arrow_forward,
                onPressed: () {},
              ),
              const SizedBox(height: 8),
              NoorButton(label: 'Resume', kind: NoorButtonKind.progress, onPressed: () {}),
              const SizedBox(height: 8),
              const NoorButton(label: 'Disabled', onPressed: null),
            ],
          ),
        ),
        height: 320,
      );
      await _golden(tester, 'noor_button');
    });

    testWidgets('noor_chip', (tester) async {
      await _pump(
        tester,
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            NoorChip(label: 'Selected', selected: true, icon: Icons.check, onTap: () {}),
            const SizedBox(width: 12),
            NoorChip(label: 'Idle', onTap: () {}),
          ],
        ),
      );
      await _golden(tester, 'noor_chip');
    });

    testWidgets('section_label', (tester) async {
      await _pump(tester, const SectionLabel('Today’s wird'));
      await _golden(tester, 'section_label');
    });

    testWidgets('progress_ring', (tester) async {
      await _pump(
        tester,
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const ProgressRing(value: 2 / 7, label: '2/7'),
            const SizedBox(width: 24),
            ProgressRing(value: 1, label: '7/7', color: _noor.accent),
            const SizedBox(width: 24),
            const ProgressRing(value: 0, label: '0/7'),
          ],
        ),
      );
      await _golden(tester, 'progress_ring');
    });

    testWidgets('streak_pattern', (tester) async {
      await _pump(
        tester,
        const Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            StreakPattern(days: 0),
            SizedBox(width: 20),
            StreakPattern(days: 5),
            SizedBox(width: 20),
            StreakPattern(days: 40),
          ],
        ),
      );
      await _golden(tester, 'streak_pattern');
    });

    testWidgets('pill_bar', (tester) async {
      await _pump(tester, _pill());
      await _golden(tester, 'pill_bar');
    });

    testWidgets('noor_nav_bar', (tester) async {
      await _pump(tester, _nav(1, (_) {}));
      await _golden(tester, 'noor_nav_bar');
    });
  });
}

Widget _pill() => PillBar(
  items: [
    PillBarItem(icon: Icons.skip_previous, tooltip: 'Previous', onTap: () {}),
    PillBarItem(icon: Icons.play_arrow, tooltip: 'Play', raised: true, onTap: () {}),
    PillBarItem(icon: Icons.skip_next, tooltip: 'Next', onTap: () {}),
  ],
);

Widget _nav(int index, ValueChanged<int> onSelect) => Padding(
  padding: const EdgeInsets.symmetric(horizontal: 16),
  child: NoorNavBar(
    index: index,
    onSelect: onSelect,
    items: const [
      (icon: Icons.today, label: 'Today'),
      (icon: Icons.menu_book, label: 'Read'),
      (icon: Icons.psychology, label: 'Memorize'),
      (icon: Icons.family_restroom, label: 'Family'),
    ],
  ),
);
