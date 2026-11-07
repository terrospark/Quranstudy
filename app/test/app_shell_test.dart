import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';

void main() {
  testWidgets('shows the five main tabs', (tester) async {
    await tester.pumpWidget(const ProviderScope(child: JariyaApp()));
    await tester.pumpAndSettle();
    for (final label in ['Read', 'Wird', 'Hifz', 'Learn', 'More']) {
      expect(find.text(label), findsWidgets);
    }
    await tester.tap(find.text('Wird'));
    await tester.pumpAndSettle();
    expect(find.text('Daily wird'), findsOneWidget);
  });
}
