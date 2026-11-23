import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/hifz/data/hifz_repository.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';

final hifzSummaryProvider = FutureProvider<HifzSummary?>((ref) async {
  final learner = ref.watch(activeLearnerProvider);
  if (learner == null) return null;
  return await ref.read(hifzRepositoryProvider).summary(learner.id);
});

final hifzDueProvider = FutureProvider<List<AyahProgress>?>((ref) async {
  final learner = ref.watch(activeLearnerProvider);
  if (learner == null) return null;
  return await ref.read(hifzRepositoryProvider).due(learner.id, isoDate(ref.read(clockProvider)()));
});

/// Memorization status of each ayah in a surah, for the active learner.
class ChapterHifzNotifier extends AsyncNotifier<Map<String, AyahProgress>> {
  ChapterHifzNotifier(this.chapter);
  final int chapter;

  @override
  Future<Map<String, AyahProgress>> build() async {
    final learner = ref.watch(activeLearnerProvider);
    if (learner == null) return {};
    return await ref.read(hifzRepositoryProvider).chapter(learner.id, chapter);
  }

  AyahStatus statusOf(String verseKey) => state.value?[verseKey]?.status ?? AyahStatus.newAyah;

  /// Sets the status of one or more ayahs (optimistic update, then saved).
  Future<void> setStatus(List<Verse> verses, AyahStatus status) async {
    final learner = ref.read(activeLearnerProvider);
    if (learner == null || verses.isEmpty) return;
    final previous = state.value ?? {};
    state = AsyncData({
      ...previous,
      for (final v in verses)
        v.verseKey: AyahProgress(
          verseKey: v.verseKey,
          chapter: v.chapter,
          juz: v.juzNumber,
          status: status,
        ),
    });
    try {
      await ref.read(hifzRepositoryProvider).setStatus(learner.id, status, [
        for (final v in verses) (verseKey: v.verseKey, juz: v.juzNumber),
      ], isoDate(ref.read(clockProvider)()));
      ref
        ..invalidate(hifzSummaryProvider)
        ..invalidate(hifzDueProvider);
    } on Object {
      state = AsyncData(previous);
      rethrow;
    }
  }
}

final AsyncNotifierProviderFamily<ChapterHifzNotifier, Map<String, AyahProgress>, int>
chapterHifzProvider = AsyncNotifierProvider.family(ChapterHifzNotifier.new);
