import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/app.dart';
import 'package:jariya/core/retry.dart';

import '../helpers/test_app.dart';

void main() {
  testWidgets('the app is dark when Appearance is pinned to dark', (tester) async {
    await tester.pumpWidget(
      jariyaScope(overrides: (await testOverrides(prefs: {'jariya.appearance': 'dark'})).cast(), child: const JariyaApp()),
    );
    await tester.pumpAndSettle();
    final app = tester.widget<MaterialApp>(find.byType(MaterialApp));
    expect(app.themeMode, ThemeMode.dark);
    expect(app.darkTheme?.brightness, Brightness.dark);
  });
}
