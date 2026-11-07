import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/widgets/quran_text.dart';

void main() {
  testWidgets('QuranText renders right-to-left without altering text', (
    tester,
  ) async {
    const ayah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';
    await tester.pumpWidget(
      const MaterialApp(home: Scaffold(body: QuranText(ayah))),
    );
    final text = tester.widget<Text>(find.byType(Text));
    expect(text.data, ayah);
    expect(text.textDirection, TextDirection.rtl);
    final dir = tester.widget<Directionality>(
      find
          .ancestor(
            of: find.byType(Text),
            matching: find.byType(Directionality),
          )
          .first,
    );
    expect(dir.textDirection, TextDirection.rtl);
  });
}
