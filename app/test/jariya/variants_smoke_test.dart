import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';

import '../helpers/fakes.dart';
import '../helpers/test_app.dart';

/// Text colours that must never appear under the other brightness. The dark set
/// also holds the legacy single-theme literals the screens used to hard-code.
Set<Color> _inks(Brightness b) => {
  for (final f in JariyaFamily.values) jariyaPalette(f, b).ink,
  if (b == Brightness.dark) ...const [
    Color(0xFFF2F2F2),
    Color(0xFFD4D4D4),
    Color(0xFFA3A3A3),
    Color(0xFFFFFFFF),
    Color(0xFFE6E6E6),
  ],
};

void main() {
  for (final family in JariyaFamily.values) {
    for (final brightness in Brightness.values) {
      testWidgets('${family.name} ${brightness.name}: main screens follow the theme', (
        tester,
      ) async {
        tester.view
          ..physicalSize = const Size(1080, 2400)
          ..devicePixelRatio = 2.625;
        addTearDown(tester.view.reset);
        final overrides = await testOverrides(
          prefs: {
            'onboarding.status': 'skipped',
            'jariya.theme': family.name,
            'jariya.appearance': brightness.name,
          },
          auth: FakeAuthService(
            user: const AuthUser(id: 'u1', email: 'a@example.org'),
          ),
          accounts: adultWithProfile(),
        );
        await tester.pumpWidget(jariyaScope(overrides: overrides, child: const JariyaApp()));
        await tester.pumpAndSettle();

        final wrong = _inks(brightness == Brightness.light ? Brightness.dark : Brightness.light);
        final right = jariyaPalette(family, brightness);

        void check(String screen) {
          expect(tester.takeException(), isNull, reason: screen);
          final theme = Theme.of(tester.element(find.byType(Scaffold).first));
          expect(theme.extension<JariyaTheme>()!.brightness, brightness, reason: screen);
          for (final t in tester.widgetList<RichText>(find.byType(RichText))) {
            final c = t.text.style?.color;
            expect(wrong.contains(c), isFalse, reason: '$screen: "${t.text.toPlainText()}" is $c');
          }
          expect(theme.scaffoldBackgroundColor, right.bg, reason: screen);
        }

        check('Today');
        for (final tab in ['Read', 'Memorize', 'Family']) {
          await tester.tap(find.byKey(ValueKey('tab-$tab')));
          await tester.pumpAndSettle();
          check(tab);
        }
      });
    }
  }
}
