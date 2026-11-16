import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/sky.dart';
import 'package:jariya/features/hifz/ui/hifz_screen.dart';
import 'package:jariya/features/hifz/ui/memorize_screen.dart';
import 'package:jariya/features/hifz/ui/quran_sky.dart';
import 'package:jariya/features/reader/domain/models.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

class _SkyContent extends FakeContentRepository {
  Chapter _c(int id, String name, int verses) => Chapter(
    id: id,
    nameSimple: name,
    nameArabic: name,
    translatedName: name,
    versesCount: verses,
    revelationPlace: 'makkah',
    firstPage: 1,
    bismillahPre: true,
  );

  @override
  Future<List<Chapter>> chapters({String language = 'en'}) async => [
    _c(1, 'Al-Fatihah', 7),
    _c(67, 'Al-Mulk', 30),
    _c(94, 'Ash-Sharh', 8),
    _c(112, 'Al-Ikhlas', 4),
  ];

  @override
  Future<List<Juz>> juzs() async => const [
    Juz(number: 29, verseMapping: {67: '1-30'}),
    Juz(number: 30, verseMapping: {94: '1-8', 112: '1-4'}),
  ];
}

FakeHifzRepository _fixture() {
  final hifz = FakeHifzRepository();
  AyahProgress p(int ch, int v, AyahStatus s, String? next) => AyahProgress(
    verseKey: '$ch:$v',
    chapter: ch,
    juz: ch == 1 ? 1 : 30,
    status: s,
    nextReviewOn: next,
  );
  for (var v = 1; v <= 8; v++) {
    hifz.ayahs['94:$v'] = p(94, v, AyahStatus.memorized, '2026-11-07');
  }
  for (var v = 1; v <= 4; v++) {
    hifz.ayahs['112:$v'] = p(112, v, AyahStatus.memorized, '2026-12-01');
  }
  hifz.ayahs['1:1'] = p(1, 1, AyahStatus.learning, null);
  hifz.lastReviewed[94] = DateTime(2026, 10, 29, 12);
  hifz.lastReviewed[112] = DateTime(2026, 11, 6, 12);
  return hifz;
}

Future<Widget> _app({FakeHifzRepository? hifz, bool profile = true}) async {
  final overrides = await testOverrides(
    auth: FakeAuthService(
      user: const AuthUser(id: 'u1', email: 'a@example.org'),
    ),
    accounts: profile ? adultWithProfile() : null,
    hifz: hifz ?? _fixture(),
    content: _SkyContent(),
  );
  final router = GoRouter(
    initialLocation: '/memorize',
    routes: [
      GoRoute(
        path: '/memorize',
        builder: (_, _) => const MemorizeScreen(),
        routes: [
          GoRoute(
            path: 'list',
            builder: (_, state) => HifzScreen(initialTab: state.uri.queryParameters['tab']),
          ),
          GoRoute(
            path: 'surah/:id',
            builder: (_, state) => Text('surah ${state.pathParameters['id']}'),
          ),
        ],
      ),
    ],
  );
  return jariyaScope(
    overrides: overrides,
    child: MaterialApp.router(
      routerConfig: router,
      theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
    ),
  );
}

void _tallScreen(WidgetTester tester) {
  tester.view
    ..physicalSize = const Size(400, 1000)
    ..devicePixelRatio = 1;
  addTearDown(tester.view.reset);
}

void main() {
  group('starStateFor', () {
    ProgressCount c(int l, int m) => ProgressCount(key: 1, learning: l, memorized: m);
    test('none without progress', () {
      expect(starStateFor(null, 7), StarState.none);
      expect(starStateFor(c(0, 0), 7), StarState.none);
    });
    test('learning when some ayahs are learning or memorized', () {
      expect(starStateFor(c(2, 0), 7), StarState.learning);
      expect(starStateFor(c(0, 3), 7), StarState.learning);
      expect(starStateFor(c(1, 6), 7), StarState.learning);
    });
    test('memorized when every ayah is memorized', () {
      expect(starStateFor(c(0, 7), 7), StarState.memorized);
    });
  });

  test('skyPositions gives 114 distinct points inside the canvas', () {
    const size = Size(360, 400);
    final pts = skyPositions(size);
    expect(pts, hasLength(114));
    expect(pts.toSet(), hasLength(114));
    for (final p in pts) {
      expect(p.dx, inInclusiveRange(0, size.width));
      expect(p.dy, inInclusiveRange(0, size.height));
    }
    // Surah 1 is at the top of the outer ring.
    expect(pts.first.dx, closeTo(size.width / 2, 0.001));
    expect(pts.first.dy, closeTo(size.height / 2 - 0.46 * size.shortestSide, 0.001));
    // Clockwise: the next star is to the right of the first.
    expect(pts[1].dx, greaterThan(pts[0].dx));
  });

  test('starAt returns the nearest star within the hit radius, else null', () {
    const stars = [Offset(50, 50), Offset(80, 50), Offset(200, 200)];
    expect(starAt(const Offset(52, 52), stars), 0);
    expect(starAt(const Offset(70, 50), stars), 1);
    expect(starAt(const Offset(200, 215), stars), 2);
    expect(starAt(const Offset(140, 120), stars), isNull);
    expect(starAt(const Offset(50, 80), stars), isNull);
  });

  testWidgets('shows summary counts and the due surah selected by default', (tester) async {
    _tallScreen(tester);
    await tester.pumpWidget(await _app());
    await tester.pumpAndSettle();
    expect(find.text('Your Quran sky'), findsOneWidget);
    expect(find.text('Each star is a surah. Memorized surahs glow.'), findsOneWidget);
    expect(find.text('Memorized'), findsOneWidget);
    expect(find.text('Learning'), findsOneWidget);
    expect(find.text('Revise today'), findsOneWidget);
    // 2 memorized surahs, 1 learning surah, 8 ayahs due.
    expect(find.text('2'), findsOneWidget);
    expect(find.text('1'), findsOneWidget);
    expect(find.text('8'), findsOneWidget);
    expect(find.text('MEMORIZED · REVISE TODAY'), findsOneWidget);
    expect(find.text('Ash-Sharh'), findsOneWidget);
    expect(find.text('Surah 94 · last revised 9 days ago'), findsOneWidget);
    expect(find.text('Revise'), findsOneWidget);
    expect(find.text('Juz 30 · 2/2'), findsOneWidget);
    expect(find.text('Juz 29'), findsOneWidget);
    expect(find.text('List view'), findsOneWidget);
  });

  testWidgets('tapping a star shows that surah with an Open button', (tester) async {
    _tallScreen(tester);
    await tester.pumpWidget(await _app());
    await tester.pumpAndSettle();
    final box = find.byType(QuranSky);
    final stars = skyPositions(tester.getSize(box));
    await tester.tapAt(tester.getTopLeft(box) + stars[111]);
    await tester.pumpAndSettle();
    expect(find.text('Al-Ikhlas'), findsOneWidget);
    expect(find.text('MEMORIZED'), findsOneWidget);
    expect(find.text('Surah 112 · last revised 1 day ago'), findsOneWidget);
    expect(find.text('Open'), findsOneWidget);
    await tester.tap(find.text('Open'));
    await tester.pumpAndSettle();
    expect(find.text('surah 112'), findsOneWidget);
  });

  testWidgets('Revise opens the list view on the Review tab', (tester) async {
    _tallScreen(tester);
    await tester.pumpWidget(await _app());
    await tester.pumpAndSettle();
    await tester.tap(find.text('Revise'));
    await tester.pumpAndSettle();
    expect(find.text('8 ayahs to revise today'), findsOneWidget);
  });

  testWidgets('List view opens the surah grid', (tester) async {
    _tallScreen(tester);
    await tester.pumpWidget(await _app());
    await tester.pumpAndSettle();
    await tester.tap(find.text('List view'));
    await tester.pumpAndSettle();
    expect(find.text('Surahs'), findsOneWidget);
    expect(find.text('Review'), findsOneWidget);
  });

  testWidgets('a juz chip highlights that juz', (tester) async {
    _tallScreen(tester);
    await tester.pumpWidget(await _app());
    await tester.pumpAndSettle();
    expect(tester.widget<QuranSky>(find.byType(QuranSky)).highlighted, isEmpty);
    await tester.tap(find.text('Juz 29'));
    await tester.pumpAndSettle();
    expect(tester.widget<QuranSky>(find.byType(QuranSky)).highlighted, {67});
  });

  testWidgets('without a profile it asks to create one', (tester) async {
    await tester.pumpWidget(await _app(profile: false));
    await tester.pumpAndSettle();
    expect(find.textContaining('Create a free profile'), findsOneWidget);
    expect(find.byType(QuranSky), findsNothing);
  });
}
