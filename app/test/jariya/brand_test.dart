import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/jariya/brand.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';

Widget _app(Widget child, {Brightness brightness = Brightness.light, bool reduce = false}) =>
    MaterialApp(
      theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, brightness)),
      builder: (context, c) => MediaQuery(
        data: MediaQuery.of(context).copyWith(disableAnimations: reduce),
        child: c!,
      ),
      home: Scaffold(body: Center(child: child)),
    );

void main() {
  test('Android launch background uses Noor bg #0A0C10', () {
    final xml = File('android/app/src/main/res/drawable/launch_background.xml').readAsStringSync();
    final colors = File('android/app/src/main/res/values/colors.xml').readAsStringSync();
    expect(xml, contains('@color/launch_background'));
    expect(colors.toUpperCase(), contains('#0A0C10'));
  });

  test('iOS AppIcon Contents.json lists every icon file and each exists', () {
    const dir = 'ios/Runner/Assets.xcassets/AppIcon.appiconset';
    final json = jsonDecode(File('$dir/Contents.json').readAsStringSync()) as Map<String, dynamic>;
    final images = (json['images'] as List).cast<Map<String, dynamic>>();
    expect(images, isNotEmpty);
    for (final i in images) {
      expect(i['filename'], isNotNull);
      expect(File('$dir/${i['filename']}').existsSync(), isTrue, reason: '${i['filename']}');
    }
  });

  test('Android xxxhdpi launcher icon is 192x192', () {
    final bytes = File('android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png').readAsBytesSync();
    final data = ByteData.sublistView(bytes);
    expect(data.getUint32(16), 192);
    expect(data.getUint32(20), 192);
  });

  test('parseJeemPath handles M L Q Z and builds a non-empty path', () {
    final p = parseSvgPath('M0 0L10 0Q10 10 0 10Z');
    final b = p.getBounds();
    expect(b.width, 10);
    expect(b.height, 10);
    expect(jeemGlyphPath().getBounds().isEmpty, isFalse);
  });

  for (final b in Brightness.values) {
    testWidgets('JeemMark paints with theme ink ($b)', (tester) async {
      await tester.pumpWidget(_app(const JeemMark(), brightness: b));
      final ink = tester.element(find.byType(JeemMark)).jariya.ink;
      final paint = tester.widget<CustomPaint>(
        find.descendant(of: find.byType(JeemMark), matching: find.byType(CustomPaint)),
      );
      expect((paint.painter! as JeemMarkPainter).color, ink);
    });
  }

  testWidgets('JeemMark uses an explicit colour', (tester) async {
    await tester.pumpWidget(_app(const JeemMark(color: Colors.red)));
    final paint = tester.widget<CustomPaint>(
      find.descendant(of: find.byType(JeemMark), matching: find.byType(CustomPaint)),
    );
    expect((paint.painter! as JeemMarkPainter).color, Colors.red);
  });

  testWidgets('JeemIntro calls onDone after ~1.45 s with motion', (tester) async {
    var done = 0;
    await tester.pumpWidget(_app(JeemIntro(onDone: () => done++)));
    await tester.pump(const Duration(milliseconds: 1400));
    expect(done, 0);
    await tester.pump(const Duration(milliseconds: 100));
    expect(done, 1);
  });

  testWidgets('JeemIntro calls onDone after 300 ms with disableAnimations', (tester) async {
    var done = 0;
    await tester.pumpWidget(_app(JeemIntro(onDone: () => done++), reduce: true));
    await tester.pump(const Duration(milliseconds: 250));
    expect(done, 0);
    await tester.pump(const Duration(milliseconds: 100));
    expect(done, 1);
  });
}
