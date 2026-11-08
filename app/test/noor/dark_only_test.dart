import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';

import '../helpers/test_app.dart';

void main() {
  testWidgets('the app is dark only', (tester) async {
    await tester.pumpWidget(
      jariyaScope(overrides: (await testOverrides()).cast(), child: const JariyaApp()),
    );
    await tester.pumpAndSettle();
    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.themeMode, ThemeMode.dark);
    expect(app.theme?.brightness, Brightness.dark);
    expect(app.darkTheme == null || app.darkTheme!.brightness == Brightness.dark, isTrue);
  });
}
