import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/features/account/data/auth_service.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/hifz/ui/hifz_screen.dart';

import 'helpers/fakes.dart';
import 'helpers/test_app.dart';

void main() {
  const signedIn = AuthUser(id: 'u1', email: 'a@example.org');

  test('status cycles new → learning → memorized → new', () {
    expect(AyahStatus.newAyah.next, AyahStatus.learning);
    expect(AyahStatus.learning.next, AyahStatus.memorized);
    expect(AyahStatus.memorized.next, AyahStatus.newAyah);
  });

  test('setting a status updates optimistically and rolls back on failure', () async {
    final hifz = FakeHifzRepository();
    final c = ProviderContainer(
      overrides: await testOverrides(
        auth: FakeAuthService(user: signedIn),
        accounts: adultWithProfile(),
        hifz: hifz,
      ),
    );
    addTearDown(c.dispose);
    c
      ..listen(meProvider, (_, _) {})
      ..listen(chapterHifzProvider(1), (_, _) {});
    await c.read(meProvider.future);
    await c.read(chapterHifzProvider(1).future);
    final n = c.read(chapterHifzProvider(1).notifier);

    await n.setStatus([sampleVerse(1, 1)], AyahStatus.memorized);
    expect(n.statusOf('1:1'), AyahStatus.memorized);
    expect(hifz.ayahs['1:1']!.juz, 1);

    hifz.failNext = true;
    await expectLater(n.setStatus([sampleVerse(1, 1)], AyahStatus.newAyah), throwsA(anything));
    expect(n.statusOf('1:1'), AyahStatus.memorized);
  });

  testWidgets('surah grid: tapping an ayah marks it as learning', (tester) async {
    final semantics = tester.ensureSemantics();
    final hifz = FakeHifzRepository();
    final overrides = await testOverrides(
      auth: FakeAuthService(user: signedIn),
      accounts: adultWithProfile(),
      hifz: hifz,
    );
    await tester.pumpWidget(wrap(const SurahHifzScreen(chapterId: 1), overrides));
    await tester.pumpAndSettle();
    await tester.tap(find.bySemanticsLabel(RegExp('^Ayah 2: New')));
    await tester.pumpAndSettle();
    expect(hifz.ayahs['1:2']!.status, AyahStatus.learning);
    expect(find.bySemanticsLabel(RegExp('^Ayah 2: Learning')), findsOneWidget);
    semantics.dispose();
  });

  testWidgets('review tab lists due ayahs and records the result', (tester) async {
    final hifz = FakeHifzRepository();
    await hifz.setStatus('l1', AyahStatus.memorized, [(verseKey: '1:3', juz: 1)], '2026-11-06');
    final overrides = await testOverrides(
      auth: FakeAuthService(user: signedIn),
      accounts: adultWithProfile(),
      hifz: hifz,
    );
    await tester.pumpWidget(wrap(const HifzScreen(), overrides));
    await tester.pumpAndSettle();
    expect(find.text('1 ayahs to revise today'), findsOneWidget);
    final c = ProviderScope.containerOf(tester.element(find.byType(HifzScreen)))
      ..listen(hifzSummaryProvider, (_, _) {});
    await tester.pumpAndSettle();
    expect(c.read(hifzSummaryProvider).value!.chapters[1]!.lastReviewedAt, isNull);
    await tester.tap(find.text('I remembered'));
    await tester.pumpAndSettle();
    expect(hifz.reviews, {'1:3': true});
    expect(find.byType(NoorCard), findsWidgets);
    // The sky's "last revised" comes from the summary, which is refreshed too.
    expect(c.read(hifzSummaryProvider).value!.chapters[1]!.lastReviewedAt, isNotNull);
  });
}
