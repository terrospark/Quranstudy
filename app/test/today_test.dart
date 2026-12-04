import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/palettes.dart';
import 'package:jariya/core/retry.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_models.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_models.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/today/domain/daily_portion_estimate.dart';
import 'package:jariya/features/today/ui/today_screen.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

class _ErrorDailyPortionRepository extends FakeDailyPortionRepository {
  @override
  Future<DailyPortionState> load(String learnerId, String date) async {
    final s = await super.load(learnerId, date);
    return DailyPortionState(
      settings: s.settings,
      today: s.today,
      streak: s.streak,
      portionError: 'content_unavailable',
    );
  }
}

class _FailingReflection extends FakeReflectionRepository {
  @override
  Future<({String from, String to})> today(String date) async => throw Exception('down');
}

void main() {
  FakeDailyPortionRepository dailyPortionWith({
    DailyPortionUnit unit = DailyPortionUnit.ayahs,
    List<String>? keys = const ['1:1', '1:2', '1:3', '1:4', '1:5'],
  }) => FakeDailyPortionRepository()
    ..settings = DailyPortionSettings(unit: unit, amount: 5)
    ..portionKeys = keys;

  Future<List<Override>> overrides({
    FakeDailyPortionRepository? dailyPortion,
    FakeAccountRepository? accounts,
    FakeHifzRepository? hifz,
    FakeReflectionRepository? reflection,
    DateTime? now,
  }) async => [
    ...await testOverrides(
      prefs: {'onboarding.status': 'skipped'},
      auth: FakeAuthService(
        user: const AuthUser(id: 'u1', email: 'a@example.org'),
      ),
      accounts: accounts ?? adultWithProfile(),
      dailyPortion: dailyPortion ?? dailyPortionWith(),
      hifz: hifz,
      reflection: reflection,
      now: now,
    ),
  ];

  Future<void> pumpToday(WidgetTester tester, List<Override> o) async {
    tester.view.physicalSize = const Size(780, 3000);
    tester.view.devicePixelRatio = 2;
    addTearDown(tester.view.reset);
    final router = GoRouter(
      initialLocation: '/today',
      routes: [
        GoRoute(path: '/today', builder: (_, _) => const TodayScreen()),
        GoRoute(
          path: '/read/surah/:id',
          builder: (_, s) =>
              Text('reader ${s.pathParameters['id']} verse ${s.uri.queryParameters['verse']}'),
        ),
        GoRoute(path: '/daily-portion', builder: (_, _) => const Text('daily portion screen')),
        GoRoute(path: '/learn', builder: (_, _) => const Text('learn screen')),
        GoRoute(path: '/memorize', builder: (_, _) => const Text('memorize screen')),
        GoRoute(path: '/onboarding', builder: (_, _) => const Text('onboarding screen')),
      ],
    );
    await tester.pumpWidget(
      jariyaScope(
        overrides: o,
        child: MaterialApp.router(
          routerConfig: router,
          theme: buildJariyaTheme(jariyaPalette(JariyaFamily.noor, Brightness.dark)),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('daily portion card shows the passage, estimate and opens the reader', (
    tester,
  ) async {
    await pumpToday(tester, await overrides());
    expect(find.text('Assalamu alaikum'), findsOneWidget);
    expect(find.text("TODAY'S DAILY_PORTION"), findsOneWidget);
    expect(find.text('Al-Fatihah 1:1–5'), findsOneWidget);
    expect(find.text('5 ayat left · about 1 minute'), findsOneWidget);
    await tester.tap(find.text('Continue reading'));
    await tester.pumpAndSettle();
    expect(find.text('reader 1 verse 1'), findsOneWidget);
  });

  testWidgets('daily portion card has an edit action that opens the daily portion screen', (
    tester,
  ) async {
    await pumpToday(tester, await overrides());
    final edit = find.byTooltip('Edit daily portion');
    expect(edit, findsOneWidget);
    final size = tester.getSize(edit);
    expect(size.width, greaterThanOrEqualTo(44));
    expect(size.height, greaterThanOrEqualTo(44));
    await tester.tap(edit);
    await tester.pumpAndSettle();
    expect(find.text('daily portion screen'), findsOneWidget);
  });

  testWidgets('continue reading goes to the first undone ayah', (tester) async {
    final dailyPortion = dailyPortionWith()..doneKeys.addAll(['1:1', '1:2']);
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    expect(find.text('3 ayat left · about 1 minute'), findsOneWidget);
    await tester.tap(find.text('Continue reading'));
    await tester.pumpAndSettle();
    expect(find.text('reader 1 verse 3'), findsOneWidget);
  });

  testWidgets('a finished portion shows the done state', (tester) async {
    final dailyPortion = dailyPortionWith()..doneKeys.addAll(['1:1', '1:2', '1:3', '1:4', '1:5']);
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    expect(find.text("Today's daily portion is done"), findsOneWidget);
    expect(find.text('Read more'), findsOneWidget);
    expect(find.text('Continue reading'), findsNothing);
  });

  testWidgets('passage title across surahs', (tester) async {
    final dailyPortion = dailyPortionWith(keys: ['1:7', '112:1']);
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    expect(find.text('Al-Fatihah 1:7 – Al-Ikhlas 112:1'), findsOneWidget);
  });

  testWidgets('streak card', (tester) async {
    final dailyPortion = dailyPortionWith()..days['2026-11-07'] = 5;
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    expect(find.text('1-day streak'), findsOneWidget);
    expect(find.text('One grace day left this week.'), findsOneWidget);
  });

  testWidgets('streak card announces the streak once (the Ripple mark is excluded)', (
    tester,
  ) async {
    final handle = tester.ensureSemantics();
    final dailyPortion = dailyPortionWith()..days['2026-11-07'] = 5;
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    final labels = find
        .bySemanticsLabel(RegExp('1-day streak'))
        .evaluate()
        .map((e) => tester.getSemantics(find.byElementPredicate((x) => x == e)).label)
        .toSet();
    expect(labels, isNotEmpty);
    final count = labels
        .map((l) => RegExp('1-day streak').allMatches(l).length)
        .fold(0, (a, b) => a + b);
    expect(count, 1);
    handle.dispose();
  });

  testWidgets('reflection card shows Arabic and translator', (tester) async {
    await pumpToday(tester, await overrides());
    expect(find.text('REFLECTION OF THE DAY'), findsOneWidget);
    expect(find.textContaining(sampleAyahText), findsOneWidget);
    expect(find.textContaining('Saheeh'), findsOneWidget);
  });

  testWidgets('a failing reflection hides only that card', (tester) async {
    await pumpToday(tester, await overrides(reflection: _FailingReflection()));
    expect(find.text('REFLECTION OF THE DAY'), findsNothing);
    expect(find.text("TODAY'S DAILY_PORTION"), findsOneWidget);
  });

  testWidgets('portion error shows the count view with Try again', (tester) async {
    await pumpToday(
      tester,
      await overrides(
        dailyPortion: _ErrorDailyPortionRepository()
          ..settings = const DailyPortionSettings(unit: DailyPortionUnit.ayahs, amount: 5),
      ),
    );
    expect(find.text('0/5'), findsOneWidget);
    expect(find.text('Try again'), findsOneWidget);
    expect(find.text('Continue reading'), findsNothing);
  });

  testWidgets('minutes unit shows the count ring and log buttons', (tester) async {
    final dailyPortion = dailyPortionWith(unit: DailyPortionUnit.minutes, keys: null);
    await pumpToday(tester, await overrides(dailyPortion: dailyPortion));
    expect(find.text('0/5'), findsOneWidget);
    expect(find.text('Try again'), findsNothing);
    await tester.tap(find.text('+5'));
    await tester.pumpAndSettle();
    expect(find.text('5/5'), findsOneWidget);
  });

  testWidgets('no daily portion set offers to set one', (tester) async {
    await pumpToday(tester, await overrides(dailyPortion: FakeDailyPortionRepository()));
    expect(find.text('Set a daily portion'), findsOneWidget);
    await tester.tap(find.text('Set a daily portion'));
    await tester.pumpAndSettle();
    expect(find.text('daily portion screen'), findsOneWidget);
  });

  testWidgets('memorize card shows progress and due count', (tester) async {
    final hifz = FakeHifzRepository()
      ..ayahs['112:1'] = const AyahProgress(
        verseKey: '112:1',
        chapter: 112,
        juz: 30,
        status: AyahStatus.memorized,
      );
    await pumpToday(tester, await overrides(hifz: hifz));
    expect(find.text('MEMORIZE'), findsOneWidget);
    expect(find.textContaining('Juz 30 · 1 to revise'), findsOneWidget);
  });

  testWidgets('learn card shows for beginners only', (tester) async {
    await pumpToday(tester, await overrides(accounts: _withLevel(ReadingLevel.cannotRead)));
    expect(find.text('Learn to read'), findsOneWidget);
    await tester.tap(find.text('Learn to read'));
    await tester.pumpAndSettle();
    expect(find.text('learn screen'), findsOneWidget);
  });

  testWidgets('a fluent reader sees no learn card', (tester) async {
    await pumpToday(tester, await overrides(accounts: _withLevel(ReadingLevel.readsFluently)));
    expect(find.text('Learn to read'), findsNothing);
  });

  testWidgets('band label follows the clock', (tester) async {
    await pumpToday(tester, await overrides(now: DateTime(2026, 11, 7, 5)));
    expect(find.text('AFTER FAJR'), findsOneWidget);
  });

  testWidgets('night band label', (tester) async {
    await pumpToday(tester, await overrides(now: DateTime(2026, 11, 7, 22)));
    expect(find.text('NIGHT'), findsOneWidget);
  });

  test('estimate copy is singular for one minute', () {
    expect(estimateLabel(1), 'about 1 minute');
    expect(estimateLabel(4), 'about 4 minutes');
  });
}

FakeAccountRepository _withLevel(ReadingLevel level) {
  final repo = adultWithProfile();
  final l = repo.learners.first;
  repo.learners[0] = Learner(
    id: l.id,
    kind: l.kind,
    nickname: l.nickname,
    ageBand: l.ageBand,
    level: level,
    goal: l.goal,
    childMode: l.childMode,
  );
  return repo;
}
