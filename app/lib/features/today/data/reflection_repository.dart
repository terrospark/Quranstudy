import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/display_text.dart';
import 'package:jariya/features/reader/domain/reader_settings.dart';

abstract class ReflectionRepository {
  /// The few ayahs set for [date] (same surah, at most five).
  Future<({String from, String to})> today(String date);
}

class ApiReflectionRepository implements ReflectionRepository {
  ApiReflectionRepository(this._api);
  final ApiClient _api;

  @override
  Future<({String from, String to})> today(String date) async {
    final j = await _api.getContent('/v1/reflection', query: {'date': date});
    return (from: j['from'] as String? ?? '', to: j['to'] as String? ?? '');
  }
}

final reflectionRepositoryProvider = Provider<ReflectionRepository>(
  (ref) => ApiReflectionRepository(ref.watch(apiClientProvider)),
);

/// The reflection of the day, ready to show.
class ReflectionView {
  const ReflectionView({
    required this.arabic,
    required this.translation,
    required this.translator,
    required this.reference,
  });
  final String arabic;
  final String translation;
  final String translator;
  final String reference;
}

final reflectionProvider = FutureProvider<ReflectionView>((ref) async {
  final date = isoDate(ref.read(clockProvider)());
  final translationId = ref.watch(readerSettingsProvider.select((s) => s.translationId));
  final range = await ref.watch(reflectionRepositoryProvider).today(date);
  final content = ref.watch(contentRepositoryProvider);

  final (c1, v1) = _split(range.from);
  final (c2, v2) = _split(range.to);
  final keys = [for (var v = v1; v <= v2; v++) '$c1:$v'];
  final verses = [for (final k in keys) await content.verse(k, translationId: translationId)];
  final chapters = await ref.watch(chaptersProvider.future);
  final name = chapters.where((c) => c.id == c1).map((c) => c.nameSimple).firstOrNull ?? '$c1';

  final first = verses.first.translations.firstOrNull;
  return ReflectionView(
    arabic: verses.map((v) => v.textUthmani).join(' '),
    translation: verses
        .map((v) => v.translations.firstOrNull?.text ?? '')
        .map(translationForDisplay)
        .where((t) => t.isNotEmpty)
        .join(' '),
    translator: first?.resourceName ?? '',
    reference: v1 == v2 ? '$name $c1:$v1' : '$name $c1:$v1–$v2',
  );
});

(int, int) _split(String key) {
  final p = key.split(':');
  return (int.parse(p[0]), int.parse(p[1]));
}
