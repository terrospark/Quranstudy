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
  // The native splash follows the system appearance: Noor light bg with the charcoal ج,
  // Noor dark bg with the white ج, so light-mode users see no dark flash.
  const res = 'android/app/src/main/res';
  String read(String path) => File(path).readAsStringSync();
  int pngWidth(String path) => ByteData.sublistView(File(path).readAsBytesSync()).getUint32(16);

  test('Android launch colour: light #F4F6F9 by default, dark #0A0C10 at night', () {
    expect(read('$res/values/colors.xml').toUpperCase(), contains('"LAUNCH_BACKGROUND">#F4F6F9'));
    expect(
      read('$res/values-night/colors.xml').toUpperCase(),
      contains('"LAUNCH_BACKGROUND">#0A0C10'),
    );
  });

  for (final dir in ['drawable', 'drawable-v21']) {
    test('Android $dir launch background: light colour with the charcoal ج', () {
      final xml = read('$res/$dir/launch_background.xml');
      expect(xml, contains('@color/launch_background'));
      expect(xml, contains('@drawable/launch_jeem"'));
    });
    test(
      'Android ${dir.replaceFirst('drawable', 'drawable-night')} launch background: white ج',
      () {
        final xml = read(
          '$res/${dir.replaceFirst('drawable', 'drawable-night')}/launch_background.xml',
        );
        expect(xml, contains('@color/launch_background'));
        expect(xml, contains('@drawable/launch_jeem_night"'));
      },
    );
  }

  test('Android 12+ splash background follows the launch colour', () {
    for (final dir in ['values-v31', 'values-night-v31']) {
      expect(
        read('$res/$dir/styles.xml'),
        contains(
          '<item name="android:windowSplashScreenBackground">@color/launch_background</item>',
        ),
        reason: dir,
      );
    }
  });

  test('splash glyphs: charcoal for light, white for dark', () {
    // Only meaningful where ImageMagick is installed (it is on the dev machine).
    final hasMagick = Process.runSync('which', ['magick']).exitCode == 0;
    for (final (path, dark) in [
      ('$res/drawable-nodpi/launch_jeem.png', true),
      ('$res/drawable-nodpi/launch_jeem_night.png', false),
      ('ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImage@3x.png', true),
      ('ios/Runner/Assets.xcassets/LaunchImage.imageset/LaunchImageDark@3x.png', false),
    ]) {
      expect(File(path).existsSync(), isTrue, reason: path);
      expect(pngWidth(path), 288, reason: path);
      if (hasMagick) {
        // Glyph pixels only (transparent ones carry no colour that matters).
        final r = Process.runSync('magick', [
          path,
          '-background',
          if (dark) 'white' else 'black',
          '-alpha',
          'remove',
          '-colorspace',
          'gray',
          '-format',
          '%[fx:minima]|%[fx:maxima]',
          'info:',
        ]);
        final parts = (r.stdout as String).trim().split('|').map(double.parse).toList();
        if (dark) {
          expect(parts[0], lessThan(0.3), reason: '$path should hold a charcoal glyph');
        } else {
          expect(parts[1], greaterThan(0.7), reason: '$path should hold a white glyph');
        }
      }
    }
  });

  test('iOS launch colour asset has Any (light) and Dark appearances', () {
    final json = jsonDecode(
      read('ios/Runner/Assets.xcassets/LaunchBackground.colorset/Contents.json'),
    ) as Map<String, dynamic>;
    final colors = (json['colors'] as List).cast<Map<String, dynamic>>();
    String hex(Map<String, dynamic> c) {
      final comp = (c['color'] as Map)['components'] as Map;
      return [
        'red',
        'green',
        'blue',
      ].map((k) => (comp[k] as String).replaceFirst('0x', '').toUpperCase()).join();
    }

    final any = colors.singleWhere((c) => c['appearances'] == null);
    final dark = colors.singleWhere(
      (c) => (c['appearances'] as List?)?.any((a) => (a as Map)['value'] == 'dark') ?? false,
    );
    expect(hex(any), 'F4F6F9');
    expect(hex(dark), '0A0C10');
  });

  test('iOS LaunchImage has dark-appearance variants and the storyboard uses the named colour', () {
    const dir = 'ios/Runner/Assets.xcassets/LaunchImage.imageset';
    final json = jsonDecode(read('$dir/Contents.json')) as Map<String, dynamic>;
    final images = (json['images'] as List).cast<Map<String, dynamic>>();
    final dark = images.where(
      (i) => (i['appearances'] as List?)?.any((a) => (a as Map)['value'] == 'dark') ?? false,
    );
    expect(dark.map((i) => i['scale']), unorderedEquals(['1x', '2x', '3x']));
    for (final i in images) {
      expect(File('$dir/${i['filename']}').existsSync(), isTrue, reason: '${i['filename']}');
    }
    final storyboard = read('ios/Runner/Base.lproj/LaunchScreen.storyboard');
    expect(storyboard, contains('<color key="backgroundColor" name="LaunchBackground"/>'));
    expect(storyboard, contains('<namedColor name="LaunchBackground">'));
  });

  test('web splash follows prefers-color-scheme (background and theme-color)', () {
    final html = read('web/index.html');
    expect(
      html,
      contains('<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F4F6F9">'),
    );
    expect(
      html,
      contains('<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0A0C10">'),
    );
    expect(html, contains('html,body{background:#F4F6F9'));
    expect(html, contains('@media (prefers-color-scheme: dark){html,body{background:#0A0C10}}'));
  });

  test('web manifest allows any orientation (iPad landscape)', () {
    final m = jsonDecode(read('web/manifest.json')) as Map<String, dynamic>;
    expect(m['orientation'], 'any');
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

  testWidgets('JeemIntro is skipped under reduced motion: onDone on the next frame', (
    tester,
  ) async {
    var done = 0;
    // pumpWidget draws one frame; its post-frame callback ends the intro, no hold.
    await tester.pumpWidget(_app(JeemIntro(onDone: () => done++), reduce: true));
    expect(done, 1);
    expect(tester.hasRunningAnimations, isFalse);
    await tester.pump(const Duration(seconds: 2));
    expect(done, 1);
  });

  test('the glyph and ring paths are parsed once and cached', () {
    expect(identical(jeemGlyphPath(), jeemGlyphPath()), isTrue);
    expect(identical(jeemRingPath(), jeemRingPath()), isTrue);
  });
}
