import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/parent_gate.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/audio/ui/audio_bar.dart';
import 'package:jariya/features/kids/domain/letter_path.dart';
import 'package:jariya/features/kids/domain/listen_progress.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

/// Short surahs offered in child mode: Al-Fatihah and the last surahs of Juz 'Amma.
const kidsSurahs = [1, 114, 113, 112, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100];

/// Child mode home: big, icon-first, audio-first. No social, chat or external links.
class KidsHomeScreen extends ConsumerWidget {
  const KidsHomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final stars = ref.watch(lessonProgressProvider).value?.totalStars ?? 0;
    final starMap = ref.watch(lessonProgressProvider).value?.stars ?? const <String, int>{};
    final catalog = ref.watch(lessonCatalogProvider).value;
    final path = catalog == null ? const <LetterStep>[] : letterPath(catalog, starMap);
    final today = letterOfTheDay(path);
    return Scaffold(
      backgroundColor: NoorColors.charcoal,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 16),
                children: [
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    runSpacing: 8,
                    children: [
                      _StarsPill(stars: stars),
                      _GrownUpsButton(
                        onTap: () async {
                          if (await showParentGate(context) && context.mounted) {
                            await context.push('/profiles');
                          }
                        },
                      ),
                    ],
                  ),
                  if (today != null) ...[
                    const SizedBox(height: 24),
                    const Text('Letter of the day', style: _heading),
                    const SizedBox(height: 16),
                    _LetterOfTheDay(step: today, allDone: path.every(_isDone)),
                    const SizedBox(height: 24),
                    const Text(
                      'Your letter path',
                      style: TextStyle(
                        fontFamily: NoorFonts.inter,
                        fontWeight: FontWeight.w500,
                        fontSize: 16,
                        color: NoorColors.silver,
                      ),
                    ),
                    const SizedBox(height: 12),
                    _LetterPath(path: path),
                  ],
                ],
              ),
            ),
            const Padding(padding: EdgeInsets.fromLTRB(20, 0, 20, 16), child: _ListenAndRepeat()),
          ],
        ),
      ),
    );
  }

  static bool _isDone(LetterStep s) => s.state == LetterStepState.done;
}

const _heading = TextStyle(
  fontFamily: NoorFonts.sora,
  fontWeight: FontWeight.w600,
  fontSize: 28,
  color: NoorColors.white,
);

class _StarsPill extends StatelessWidget {
  const _StarsPill({required this.stars});
  final int stars;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      key: const Key('starsChip'),
      color: NoorColors.surface,
      shape: const StadiumBorder(side: BorderSide(color: NoorColors.line)),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: () => context.push('/kids/stars'),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56, minWidth: 56),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 20),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.star_rounded, color: NoorColors.white, size: 24),
                const SizedBox(width: 8),
                Text(
                  '$stars stars',
                  style: const TextStyle(
                    fontFamily: NoorFonts.inter,
                    fontWeight: FontWeight.w600,
                    fontSize: 18,
                    color: NoorColors.white,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _GrownUpsButton extends StatelessWidget {
  const _GrownUpsButton({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      key: const Key('grownUps'),
      color: Colors.transparent,
      shape: const StadiumBorder(side: BorderSide(color: NoorColors.glassLine)),
      child: InkWell(
        customBorder: const StadiumBorder(),
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56, minWidth: 56),
          child: const Padding(
            padding: EdgeInsets.symmetric(horizontal: 16),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.lock_outline, color: NoorColors.silver, size: 18),
                SizedBox(width: 8),
                Text(
                  'Grown-ups',
                  style: TextStyle(
                    fontFamily: NoorFonts.inter,
                    fontWeight: FontWeight.w500,
                    fontSize: 14,
                    color: NoorColors.silver,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _LetterOfTheDay extends ConsumerWidget {
  const _LetterOfTheDay({required this.step, required this.allDone});
  final LetterStep step;
  final bool allDone;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final item = step.item;
    void soon(String message) => ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
    return NoorCard(
      glow: true,
      child: Row(
        children: [
          Semantics(
            button: true,
            label: 'Open lesson for ${item.name}',
            child: Material(
              key: const Key('letterTile'),
              color: NoorColors.white,
              borderRadius: BorderRadius.circular(NoorRadii.r32),
              child: InkWell(
                borderRadius: BorderRadius.circular(NoorRadii.r32),
                onTap: () => context.push('/kids/learn/lesson/${step.lessonId}'),
                child: SizedBox(
                  width: 128,
                  height: 128,
                  child: Center(
                    child: Text(
                      item.glyph,
                      style: const TextStyle(
                        fontFamily: NoorFonts.kufi,
                        fontSize: 72,
                        color: NoorColors.charcoal,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.name,
                  style: const TextStyle(
                    fontFamily: NoorFonts.sora,
                    fontWeight: FontWeight.w600,
                    fontSize: 28,
                    color: NoorColors.white,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  allDone ? 'All letters done' : 'Sounds like “${item.transliteration}”',
                  style: const TextStyle(
                    fontFamily: NoorFonts.inter,
                    fontSize: 15,
                    color: NoorColors.silver,
                  ),
                ),
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    _RoundButton(
                      tooltip: 'Hear the letter',
                      icon: Icons.volume_up_rounded,
                      fill: NoorColors.sky,
                      onTap: () {
                        final url = item.audio;
                        if (url == null) {
                          soon('Audio coming soon');
                        } else {
                          unawaited(ref.read(wordAudioProvider)(url));
                        }
                      },
                    ),
                    _RoundButton(
                      tooltip: 'Tracing coming soon',
                      icon: Icons.edit_outlined,
                      fill: NoorColors.white,
                      onTap: () => soon('Tracing coming soon'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _RoundButton extends StatelessWidget {
  const _RoundButton({
    required this.tooltip,
    required this.icon,
    required this.fill,
    required this.onTap,
    this.size = 56,
  });
  final String tooltip;
  final IconData icon;
  final Color fill;
  final VoidCallback onTap;
  final double size;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: tooltip,
    child: Semantics(
      button: true,
      label: tooltip,
      excludeSemantics: true,
      child: Material(
        color: fill,
        shape: const CircleBorder(),
        child: InkWell(
          customBorder: const CircleBorder(),
          onTap: onTap,
          child: SizedBox(
            width: size,
            height: size,
            child: Icon(icon, color: NoorColors.charcoal, size: size * 0.43),
          ),
        ),
      ),
    ),
  );
}

class _LetterPath extends StatelessWidget {
  const _LetterPath({required this.path});
  final List<LetterStep> path;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 96,
    child: Stack(
      alignment: Alignment.center,
      children: [
        Container(height: 2, color: NoorColors.line),
        ListView.separated(
          scrollDirection: Axis.horizontal,
          itemCount: path.length,
          separatorBuilder: (_, _) => const SizedBox(width: 12),
          itemBuilder: (context, i) => _PathTile(step: path[i]),
        ),
      ],
    ),
  );
}

class _PathTile extends StatelessWidget {
  const _PathTile({required this.step});
  final LetterStep step;

  @override
  Widget build(BuildContext context) {
    final locked = step.state == LetterStepState.locked;
    final next = step.state == LetterStepState.next;
    final size = next ? 88.0 : 68.0;
    final circle = Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        shape: BoxShape.circle,
        color: locked ? NoorColors.surface : NoorColors.white,
        border: next ? Border.all(color: NoorColors.sky, width: 3) : null,
      ),
      child: Text(
        step.item.glyph,
        style: TextStyle(
          fontFamily: NoorFonts.kufi,
          fontSize: next ? 40 : 30,
          color: locked ? NoorColors.grey : NoorColors.charcoal,
        ),
      ),
    );
    return Center(
      child: Semantics(
        button: !locked,
        label: '${step.item.name}${locked ? ', locked' : ''}',
        excludeSemantics: true,
        child: locked
            ? Opacity(opacity: 0.6, child: circle)
            : InkWell(
                customBorder: const CircleBorder(),
                onTap: () => context.push('/kids/learn/lesson/${step.lessonId}'),
                child: circle,
              ),
      ),
    );
  }
}

class _ListenAndRepeat extends ConsumerWidget {
  const _ListenAndRepeat();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final surah = kidsSurahFor(ref.watch(clockProvider)());
    final audio = ref.watch(audioControllerProvider);
    ref.watch(kidsListenProgressProvider);
    final filled = ref.read(kidsListenProgressProvider.notifier).today;
    final name =
        ref
            .watch(chaptersProvider)
            .value
            ?.where((c) => c.id == surah)
            .map((c) => c.nameSimple)
            .firstOrNull ??
        'Surah $surah';
    final playing = audio.chapter == surah && audio.isActive;
    return NoorCard(
      child: Row(
        children: [
          Expanded(
            child: InkWell(
              onTap: () => context.push('/kids/listen'),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Listen and repeat',
                    style: TextStyle(
                      fontFamily: NoorFonts.inter,
                      fontWeight: FontWeight.w500,
                      fontSize: 14,
                      color: NoorColors.silver,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    name,
                    style: const TextStyle(
                      fontFamily: NoorFonts.sora,
                      fontWeight: FontWeight.w600,
                      fontSize: 24,
                      color: NoorColors.white,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Semantics(
                    label: '$filled of $kidsListenGoal listens today',
                    excludeSemantics: true,
                    child: Row(
                      children: [
                        for (var i = 0; i < kidsListenGoal; i++)
                          Container(
                            width: 28,
                            height: 6,
                            margin: const EdgeInsets.only(right: 6),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(3),
                              color: i < filled ? NoorColors.white : NoorColors.line,
                            ),
                          ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(width: 16),
          _RoundButton(
            tooltip: playing ? 'Pause' : 'Play $name',
            icon: playing ? Icons.pause_rounded : Icons.play_arrow_rounded,
            fill: NoorColors.white,
            size: 74,
            onTap: () async {
              final ctrl = ref.read(audioControllerProvider.notifier);
              if (playing) {
                await ctrl.pause();
              } else {
                await ctrl.playChapter(surah);
              }
            },
          ),
        ],
      ),
    );
  }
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
            padding: const EdgeInsets.all(16),
            children: [
              for (final id in kidsSurahs)
                if (byId[id] case final c?)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: NoorCard(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: ListTile(
                        minTileHeight: 72,
                        contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                        title: Text(
                          c.nameArabic,
                          textDirection: TextDirection.rtl,
                          style: const TextStyle(fontSize: 30, fontFamily: NoorFonts.kufi),
                        ),
                        subtitle: Text(c.nameSimple),
                        trailing: IconButton.filled(
                          iconSize: 36,
                          style: IconButton.styleFrom(
                            backgroundColor: NoorColors.white,
                            foregroundColor: NoorColors.charcoal,
                            fixedSize: const Size(64, 64),
                          ),
                          tooltip: 'Play ${c.nameSimple}',
                          icon: Icon(
                            audio.chapter == c.id && audio.isActive
                                ? Icons.pause
                                : Icons.play_arrow,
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
            const Icon(Icons.star_rounded, size: 96, color: NoorColors.sky),
            Text('${p.totalStars} stars', style: t.displaySmall, textAlign: TextAlign.center),
            const SizedBox(height: 24),
            if (p.badges.isEmpty)
              Text(
                'Finish a lesson to earn your first badge!',
                style: t.bodyLarge,
                textAlign: TextAlign.center,
              )
            else
              Wrap(
                spacing: 12,
                runSpacing: 12,
                alignment: WrapAlignment.center,
                children: [
                  for (final b in p.badges)
                    Chip(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 16),
                      avatar: const Icon(Icons.emoji_events, color: NoorColors.sky),
                      label: Text(badgeLabel(b), style: t.titleSmall?.copyWith(fontSize: 16)),
                    ),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
