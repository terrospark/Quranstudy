import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';

import 'helpers/test_app.dart';

void main() {
  testWidgets('shows the five main tabs and the surah list', (tester) async {
    final overrides = await testOverrides(prefs: {'onboarding.status': 'skipped'});
    await tester.pumpWidget(ProviderScope(overrides: overrides, child: const JariyaApp()));
    await tester.pumpAndSettle();
    for (final label in ['Read', 'Wird', 'Hifz', 'Learn', 'More']) {
      expect(find.text(label), findsWidgets);
    }
    expect(find.text('Al-Fatihah'), findsOneWidget);
    await tester.tap(find.text('Wird'));
    await tester.pumpAndSettle();
    expect(find.text('Daily wird'), findsOneWidget);
  });
}
