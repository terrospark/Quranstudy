import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';

/// Qaida-style lessons for beginners: letters, sounds and joining.
class LearnScreen extends ConsumerWidget {
  const LearnScreen({this.basePath = '/learn', super.key});

  /// Where lesson routes live ('/learn' or '/kids/learn').
  final String basePath;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final progress = ref.watch(lessonProgressProvider).value;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Learn to read'),
        actions: [if (basePath == '/learn') const ProfileButton()],
      ),
      body: AsyncView<LessonCatalog>(
        value: ref.watch(lessonCatalogProvider),
        onRetry: () => ref.invalidate(lessonCatalogProvider),
        builder: (catalog) => ListView(
          padding: const EdgeInsets.all(12),
          children: [
            for (final unit in catalog.units) ...[
              Padding(
                padding: const EdgeInsets.fromLTRB(4, 16, 4, 4),
                child: Text(unit.title, style: Theme.of(context).textTheme.titleLarge),
              ),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: Text(unit.description, style: Theme.of(context).textTheme.bodySmall),
              ),
              for (final lesson in unit.lessons)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: NoorCard(
                    padding: const EdgeInsets.symmetric(vertical: 4),
                    radius: NoorRadii.r20,
                    child: ListTile(
                      leading: Text(
                        lesson.items.first.glyph,
                        style: const TextStyle(fontSize: 32, fontFamily: NoorFonts.kufi),
                        textDirection: TextDirection.rtl,
                      ),
                      title: Text(lesson.title),
                      subtitle: Text('${lesson.items.length} items'),
                      trailing: StarRow(stars: progress?.stars[lesson.id] ?? 0),
                      onTap: () => context.push('$basePath/lesson/${lesson.id}'),
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class StarRow extends StatelessWidget {
  const StarRow({required this.stars, this.size = 20, super.key});
  final int stars;
  final double size;

  @override
  Widget build(BuildContext context) => Semantics(
    label: '$stars of 3 stars',
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < 3; i++)
          Icon(
            i < stars ? Icons.star_rounded : Icons.star_outline_rounded,
            size: size,
            color: i < stars ? context.jariya.accent : context.jariya.glassEdge,
          ),
      ],
    ),
  );
}
