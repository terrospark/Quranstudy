import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/network/api_client.dart';
import 'package:jariya/core/providers.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';

abstract class LessonRepository {
  Future<LessonCatalog> catalog();
  Future<LessonProgress> progress(String learnerId);

  /// Saves stars for a lesson; returns badges newly earned.
  Future<List<String>> complete(String learnerId, String lessonId, int stars);
}

class ApiLessonRepository implements LessonRepository {
  ApiLessonRepository(this._api);
  final ApiClient _api;

  @override
  Future<LessonCatalog> catalog() async =>
      LessonCatalog.fromJson(await _api.getContent('/v1/lessons'));

  @override
  Future<LessonProgress> progress(String learnerId) async {
    final j = ((await _api.request('GET', '/v1/learners/$learnerId/lessons'))! as Map)
        .cast<String, dynamic>();
    return LessonProgress(
      stars: {
        for (final p in (j['progress'] as List).whereType<Map<String, dynamic>>())
          p['lesson_id'] as String: (p['stars'] as num).toInt(),
      },
      badges: [
        for (final b in (j['badges'] as List).whereType<Map<String, dynamic>>())
          b['badge_key'] as String,
      ],
    );
  }

  @override
  Future<List<String>> complete(String learnerId, String lessonId, int stars) async {
    final j =
        (await _api.request(
              'PUT',
              '/v1/learners/$learnerId/lessons/$lessonId',
              body: {'stars': stars},
            ))!
            as Map;
    return (j['new_badges'] as List? ?? const []).cast<String>();
  }
}

final lessonRepositoryProvider = Provider<LessonRepository>(
  (ref) => ApiLessonRepository(ref.watch(apiClientProvider)),
);

final lessonCatalogProvider = FutureProvider<LessonCatalog>(
  (ref) async => await ref.watch(lessonRepositoryProvider).catalog(),
);

/// Stars and badges of the active learner (empty when not signed in).
final lessonProgressProvider = FutureProvider<LessonProgress>((ref) async {
  final learner = ref.watch(activeLearnerProvider);
  if (learner == null) return const LessonProgress(stars: {}, badges: []);
  return await ref.read(lessonRepositoryProvider).progress(learner.id);
});
