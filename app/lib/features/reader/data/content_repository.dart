import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/reader/domain/models.dart';

/// Read-only access to Quran content through the Jariya server.
/// Kept behind an interface so offline Content Sync can be added later.
abstract class ContentRepository {
  Future<List<Chapter>> chapters({String language = 'en'});
  Future<List<Juz>> juzs();
  Future<VersePage> chapterVerses(
    int chapter, {
    int page = 1,
    int? translationId,
    String language = 'en',
  });
  Future<List<Verse>> pageVerses(
    int page, {
    int? translationId,
    String language = 'en',
  });
  Future<Verse> verse(String key, {int? translationId, String language = 'en'});
  Future<List<TranslationResource>> translations({String language = 'en'});
  Future<List<Reciter>> reciters({String language = 'en'});
  Future<List<AyahAudio>> chapterAudio(int reciterId, int chapter);
}

class ApiContentRepository implements ContentRepository {
  ApiContentRepository(this._api);
  final ApiClient _api;

  Map<String, String> _q(String language, int? translationId) => {
    'language': language,
    if (translationId != null) 'translations': '$translationId',
  };

  List<Json> _list(Json body, String key) =>
      (body[key] as List? ?? const []).whereType<Json>().toList();

  @override
  Future<List<Chapter>> chapters({String language = 'en'}) async {
    final body = await _api.getContent(
      '/v1/content/chapters',
      query: {'language': language},
    );
    return _list(body, 'chapters').map(Chapter.fromJson).toList();
  }

  @override
  Future<List<Juz>> juzs() async {
    final body = await _api.getContent('/v1/content/juzs');
    // The API may list a juz more than once; keep the first of each number.
    final seen = <int>{};
    return _list(
      body,
      'juzs',
    ).map(Juz.fromJson).where((j) => seen.add(j.number)).toList();
  }

  @override
  Future<VersePage> chapterVerses(
    int chapter, {
    int page = 1,
    int? translationId,
    String language = 'en',
  }) async {
    final body = await _api.getContent(
      '/v1/content/chapters/$chapter/verses',
      query: {
        ..._q(language, translationId),
        'page': '$page',
        'per_page': '50',
      },
    );
    return VersePage.fromJson(body);
  }

  @override
  Future<List<Verse>> pageVerses(
    int page, {
    int? translationId,
    String language = 'en',
  }) async {
    final body = await _api.getContent(
      '/v1/content/pages/$page/verses',
      query: _q(language, translationId),
    );
    return VersePage.fromJson(body).verses;
  }

  @override
  Future<Verse> verse(
    String key, {
    int? translationId,
    String language = 'en',
  }) async {
    final body = await _api.getContent(
      '/v1/content/verses/$key',
      query: _q(language, translationId),
    );
    return Verse.fromJson(body['verse'] as Json? ?? const {});
  }

  @override
  Future<List<TranslationResource>> translations({
    String language = 'en',
  }) async {
    final body = await _api.getContent(
      '/v1/content/translations',
      query: {'language': language},
    );
    return _list(
      body,
      'translations',
    ).map(TranslationResource.fromJson).toList();
  }

  @override
  Future<List<Reciter>> reciters({String language = 'en'}) async {
    final body = await _api.getContent(
      '/v1/content/reciters',
      query: {'language': language},
    );
    return _list(body, 'recitations').map(Reciter.fromJson).toList();
  }

  @override
  Future<List<AyahAudio>> chapterAudio(int reciterId, int chapter) async {
    final files = <AyahAudio>[];
    int? page = 1;
    while (page != null) {
      final body = await _api.getContent(
        '/v1/content/recitations/$reciterId/chapters/$chapter',
        query: {'page': '$page', 'per_page': '50'},
      );
      files.addAll(_list(body, 'audio_files').map(AyahAudio.fromJson));
      final next = Pagination.fromJson(body['pagination']).nextPage;
      page = next != null && next > page ? next : null;
    }
    return files;
  }
}

final contentRepositoryProvider = Provider<ContentRepository>(
  (ref) => ApiContentRepository(ref.watch(apiClientProvider)),
);
