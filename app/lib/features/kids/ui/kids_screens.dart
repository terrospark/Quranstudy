import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/audio/ui/audio_bar.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';

/// Short surahs offered in child mode: Al-Fatihah and the last surahs of Juz 'Amma.
const kidsSurahs = [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100];

/// Child mode home: big, icon-first, audio-first. No social, chat or external links.
class KidsHomeScreen extends ConsumerWidget {
  const KidsHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final learner = ref.watch(activeLearnerProvider);
    final stars = ref.watch(lessonProgressProvider).value?.totalStars ?? 0;
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(
        title: Text('Assalamu alaikum, ${learner?.nickname ?? 'friend'}!'),
        actions: [
          IconButton(
            tooltip: 'For parents',
            icon: const Icon(Icons.lock_outline),
            onPressed: () async {
              if (await showParentGate(context) && context.mounted) {
                await context.push('/profiles');
              }
            },
          ),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Expanded(
                child: _BigTile(
                  icon: Icons.headphones,
                  label: 'Listen',
                  color: Colors.teal,
                  onTap: () => context.push('/kids/listen'),
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _BigTile(
                  icon: Icons.abc,
                  label: 'Learn letters',
                  color: Colors.indigo,
                  onTap: () => context.push('/kids/learn'),
                ),
              ),
              const SizedBox(height: 16),
              Expanded(
                child: _BigTile(
                  icon: Icons.star_rounded,
                  label: 'My stars ($stars)',
                  color: Colors.amber.shade800,
                  onTap: () => context.push('/kids/stars'),
                ),
              ),
              const SizedBox(height: 8),
              Text('Jariya is free, with no ads.', style: t.bodySmall, textAlign: TextAlign.center),
            ],
          ),
        ),
      ),
    );
  }
}

class _BigTile extends StatelessWidget {
  const _BigTile({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: color,
    borderRadius: BorderRadius.circular(24),
    child: InkWell(
      borderRadius: BorderRadius.circular(24),
      onTap: onTap,
      child: Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 72, color: Colors.white),
            Text(
              label,
              style: Theme.of(context).textTheme.headlineMedium?.copyWith(color: Colors.white),
            ),
          ],
        ),
      ),
    ),
  );
}

/// Audio-first list of short surahs with big play buttons.
class KidsListenScreen extends ConsumerWidget {
  const KidsListenScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final audio = ref.watch(audioControllerProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Listen')),
      bottomNavigationBar: const AudioBar(),
      body: AsyncView<List<Chapter>>(
        value: ref.watch(chaptersProvider),
        onRetry: () => ref.invalidate(chaptersProvider),
        builder: (chapters) {
          final byId = {for (final c in chapters) c.id: c};
          return ListView(
            padding: const EdgeInsets.all(12),
            children: [
              for (final id in kidsSurahs)
                if (byId[id] case final c?)
                  Card(
                    child: ListTile(
                      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                      title: Text(
                        c.nameArabic,
                        textDirection: TextDirection.rtl,
                        style: const TextStyle(fontSize: 30),
                      ),
                      subtitle: Text(c.nameSimple),
                      trailing: IconButton.filled(
                        iconSize: 40,
                        tooltip: 'Play ${c.nameSimple}',
                        icon: Icon(
                          audio.chapter == c.id && audio.isActive ? Icons.pause : Icons.play_arrow,
                        ),
                        onPressed: () async {
                          final ctrl = ref.read(audioControllerProvider.notifier);
                          if (audio.chapter == c.id && audio.isActive) {
                            await ctrl.pause();
                          } else {
                            await ctrl.playChapter(c.id);
                          }
                        },
                      ),
                    ),
                  ),
            ],
          );
        },
      ),
    );
  }
}

class KidsStarsScreen extends ConsumerWidget {
  const KidsStarsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    return Scaffold(
      appBar: AppBar(title: const Text('My stars')),
      body: AsyncView<LessonProgress>(
        value: ref.watch(lessonProgressProvider),
        onRetry: () => ref.invalidate(lessonProgressProvider),
        builder: (p) => ListView(
          padding: const EdgeInsets.all(24),
          children: [
            Icon(Icons.star_rounded, size: 96, color: Colors.amber.shade700),
            Text('${p.totalStars} stars', style: t.displaySmall, textAlign: TextAlign.center),
            const SizedBox(height: 24),
            if (p.badges.isEmpty)
              const Text('Finish a lesson to earn your first badge!', textAlign: TextAlign.center)
            else
              Wrap(
                spacing: 12,
                runSpacing: 12,
                alignment: WrapAlignment.center,
                children: [
                  for (final b in p.badges)
                    Chip(
                      avatar: const Icon(Icons.emoji_events),
                      label: Text(badgeLabel(b), style: t.titleMedium),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
