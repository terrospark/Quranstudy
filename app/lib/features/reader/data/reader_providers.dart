import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';

final chaptersProvider = FutureProvider<List<Chapter>>(
  (ref) => ref.watch(contentRepositoryProvider).chapters(),
);

final juzsProvider = FutureProvider<List<Juz>>(
  (ref) => ref.watch(contentRepositoryProvider).juzs(),
);

final FutureProviderFamily<Chapter, int> chapterProvider =
    FutureProvider.family<Chapter, int>((ref, id) async {
      final all = await ref.watch(chaptersProvider.future);
      return all.firstWhere((c) => c.id == id);
    });

/// All verses of a chapter (fetched in pages of 50) with the chosen translation.
final FutureProviderFamily<List<Verse>, int> chapterVersesProvider =
    FutureProvider.family<List<Verse>, int>((ref, chapter) async {
      final repo = ref.watch(contentRepositoryProvider);
      final translationId = ref.watch(
        readerSettingsProvider.select((s) => s.translationId),
      );
      final verses = <Verse>[];
      int? page = 1;
      while (page != null) {
        final result = await repo.chapterVerses(
          chapter,
          page: page,
          translationId: translationId,
        );
        verses.addAll(result.verses);
        final next = result.pagination.nextPage;
        page = next != null && next > page ? next : null;
      }
      return verses;
    });

/// Verses (with words) on one Mushaf page.
final FutureProviderFamily<List<Verse>, int> mushafPageProvider =
    FutureProvider.family<List<Verse>, int>((ref, page) {
      final translationId = ref.watch(
        readerSettingsProvider.select((s) => s.translationId),
      );
      return ref
          .watch(contentRepositoryProvider)
          .pageVerses(page, translationId: translationId);
    });

final translationsProvider = FutureProvider<List<TranslationResource>>(
  (ref) => ref.watch(contentRepositoryProvider).translations(),
);

final recitersProvider = FutureProvider<List<Reciter>>(
  (ref) => ref.watch(contentRepositoryProvider).reciters(),
);
