import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/glass.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/widgets.dart';

import '../helpers/test_app.dart';

/// One source of truth: `JariyaTheme.effects`, set by `JariyaEffectsGate` from reduced
/// motion, high contrast, Reduce glass and the low-end decision.
void main() {
  Future<void> pump(
    WidgetTester tester, {
    bool highContrast = false,
    bool reduceGlass = false,
  }) async {
    tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(
      highContrast: highContrast,
    );
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    final o = await testOverrides(prefs: {'jariya.reduceGlass': reduceGlass});
    await tester.pumpWidget(
      wrap(
        Scaffold(
          body: Column(
            children: [
              const NoorCard(key: ValueKey('card'), glow: true, child: Text('card')),
              const GlassSurface(sheen: true, child: SizedBox(width: 100, height: 60)),
              Builder(builder: (context) => Text('on: ${glassOn(context)}')),
            ],
          ),
        ),
        o,
      ),
    );
    await tester.pump();
  }

  List<BoxShadow>? cardShadow(WidgetTester tester) {
    final box = tester.widget<DecoratedBox>(
      find
          .descendant(of: find.byKey(const ValueKey('card')), matching: find.byType(DecoratedBox))
          .first,
    );
    return (box.decoration as BoxDecoration).boxShadow;
  }

  testWidgets('all clear: glow, sheen and glass on', (tester) async {
    await pump(tester);
    expect(find.text('on: true'), findsOneWidget);
    expect(cardShadow(tester), isNotEmpty);
    expect(tester.hasRunningAnimations, isTrue);
    expect(tester.element(find.text('card')).jariya.effects, isTrue);
  });

  for (final (label, highContrast, reduceGlass) in [
    ('high contrast', true, false),
    ('Reduce glass', false, true),
  ]) {
    testWidgets('$label turns off NoorCard glow, sheen and glass', (tester) async {
      await pump(tester, highContrast: highContrast, reduceGlass: reduceGlass);
      expect(tester.element(find.text('card')).jariya.effects, isFalse);
      expect(find.text('on: false'), findsOneWidget);
      expect(cardShadow(tester), isNull);
      expect(find.byType(BackdropFilter), findsNothing);
      expect(tester.hasRunningAnimations, isFalse);
    });
  }
}
