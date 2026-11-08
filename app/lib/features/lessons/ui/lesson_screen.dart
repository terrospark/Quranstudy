import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/audio/domain/audio_controller.dart';
import 'package:jariya/features/family/domain/family_providers.dart';
import 'package:jariya/features/lessons/data/lesson_repository.dart';
import 'package:jariya/features/lessons/domain/lesson_models.dart';
import 'package:jariya/features/lessons/domain/practice.dart';
import 'package:jariya/features/lessons/ui/learn_screen.dart';

/// A lesson: first meet each item (glyph, name, sound), then a short practice.
class LessonScreen extends ConsumerWidget {
  const LessonScreen({required this.lessonId, super.key});
  final String lessonId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncView<LessonCatalog>(
      value: ref.watch(lessonCatalogProvider),
      builder: (catalog) {
        final lesson = catalog.lesson(lessonId);
        if (lesson == null) {
          return Scaffold(
            appBar: AppBar(),
            body: const Center(child: Text('Lesson not found')),
          );
        }
        return _LessonFlow(lesson: lesson);
      },
    );
  }
}

class _LessonFlow extends StatefulWidget {
  const _LessonFlow({required this.lesson});
  final Lesson lesson;

  @override
  State<_LessonFlow> createState() => _LessonFlowState();
}

class _LessonFlowState extends State<_LessonFlow> {
  bool _practising = false;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.lesson.title)),
      body: _practising
          ? _Practice(lesson: widget.lesson)
          : _Meet(lesson: widget.lesson, onDone: () => setState(() => _practising = true)),
    );
  }
}

class _Meet extends ConsumerStatefulWidget {
  const _Meet({required this.lesson, required this.onDone});
  final Lesson lesson;
  final VoidCallback onDone;

  @override
  ConsumerState<_Meet> createState() => _MeetState();
}

class _MeetState extends ConsumerState<_Meet> {
  final _page = PageController();
  int _index = 0;

  @override
  void dispose() {
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final items = widget.lesson.items;
    final last = _index == items.length - 1;
    return Column(
      children: [
        LinearProgressIndicator(value: (_index + 1) / items.length),
        Expanded(
          child: PageView.builder(
            controller: _page,
            itemCount: items.length,
            onPageChanged: (i) => setState(() => _index = i),
            itemBuilder: (_, i) => _ItemCard(item: items[i]),
          ),
        ),
        Padding(
          padding: const EdgeInsets.all(16),
          child: NoorButton(
            onPressed: last
                ? widget.onDone
                : () => _page.nextPage(
                    duration: const Duration(milliseconds: 250),
                    curve: Curves.easeOut,
                  ),
            label: last ? 'Practice' : 'Next',
          ),
        ),
      ],
    );
  }
}

class _ItemCard extends ConsumerWidget {
  const _ItemCard({required this.item});
  final LessonItem item;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          NoorCard(
            radius: NoorRadii.r32,
            padding: const EdgeInsets.symmetric(horizontal: 40, vertical: 16),
            child: Text(
              item.glyph,
              textDirection: TextDirection.rtl,
              style: const TextStyle(fontSize: 120, height: 1.4, fontFamily: NoorFonts.kufi),
            ),
          ),
          const SizedBox(height: 16),
          Text(item.name, style: t.headlineMedium),
          if (item.transliteration.isNotEmpty)
            Text('“${item.transliteration}”', style: t.titleMedium),
          const SizedBox(height: 16),
          AudioSlotButton(url: item.audio),
        ],
      ),
    );
  }
}

/// Plays an item's audio, or explains that the recording is not added yet.
class AudioSlotButton extends ConsumerWidget {
  const AudioSlotButton({required this.url, super.key});
  final String? url;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (url == null) {
      return const NoorButton(
        label: 'Audio coming soon',
        kind: NoorButtonKind.secondary,
        expand: false,
        onPressed: null,
      );
    }
    return NoorButton(
      icon: Icons.volume_up,
      label: 'Listen',
      expand: false,
      onPressed: () => ref.read(wordAudioProvider)(url!),
    );
  }
}

class _Practice extends ConsumerStatefulWidget {
  const _Practice({required this.lesson});
  final Lesson lesson;

  @override
  ConsumerState<_Practice> createState() => _PracticeState();
}

class _PracticeState extends ConsumerState<_Practice> {
  late final List<PracticeQuestion> _questions = buildPractice(widget.lesson);
  int _index = 0;
  int _mistakes = 0;
  String? _wrongId;
  int? _stars;
  List<String> _newBadges = const [];

  Future<void> _answer(LessonItem chosen) async {
    final q = _questions[_index];
    if (chosen.id != q.answer.id) {
      setState(() {
        _mistakes++;
        _wrongId = chosen.id;
      });
      return;
    }
    if (_index < _questions.length - 1) {
      setState(() {
        _index++;
        _wrongId = null;
      });
      return;
    }
    final stars = starsFor(_mistakes);
    setState(() => _stars = stars);
    final learner = ref.read(activeLearnerProvider);
    if (learner != null) {
      final badges = await ref
          .read(lessonRepositoryProvider)
          .complete(learner.id, widget.lesson.id, stars);
      ref
        ..invalidate(lessonProgressProvider)
        ..invalidate(learnerSummaryProvider(learner.id));
      if (mounted) setState(() => _newBadges = badges);
    }
  }

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    if (_stars != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('Well done!', style: t.headlineMedium),
              const SizedBox(height: 12),
              StarRow(stars: _stars!, size: 48),
              for (final b in _newBadges)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: Chip(
                    avatar: const Icon(Icons.emoji_events),
                    label: Text('New badge: ${badgeLabel(b)}'),
                  ),
                ),
              const SizedBox(height: 24),
              NoorButton(
                onPressed: () => Navigator.of(context).maybePop(),
                label: 'Back to lessons',
                expand: false,
              ),
            ],
          ),
        ),
      );
    }
    final q = _questions[_index];
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          LinearProgressIndicator(value: _index / _questions.length),
          const SizedBox(height: 24),
          Text(
            'Which one is “${q.answer.name}”?',
            style: t.headlineSmall,
            textAlign: TextAlign.center,
          ),
          const SizedBox(height: 8),
          Center(child: AudioSlotButton(url: q.answer.audio)),
          const SizedBox(height: 24),
          Wrap(
            alignment: WrapAlignment.center,
            spacing: 16,
            runSpacing: 16,
            children: [
              for (final o in q.options)
                SizedBox.square(
                  dimension: 96,
                  child: OutlinedButton(
                    key: Key('option_${o.id}'),
                    style: OutlinedButton.styleFrom(
                      padding: EdgeInsets.zero,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(NoorRadii.r24),
                      ),
                      backgroundColor: _wrongId == o.id
                          ? Theme.of(context).colorScheme.error.withValues(alpha: 0.2)
                          : context.jariya.glassTop,
                    ),
                    onPressed: () => _answer(o),
                    child: Text(
                      o.glyph,
                      textDirection: TextDirection.rtl,
                      style: const TextStyle(fontSize: 40, fontFamily: NoorFonts.kufi),
                    ),
                  ),
                ),
            ],
          ),
          if (_wrongId != null)
            const Padding(
              padding: EdgeInsets.only(top: 16),
              child: Text('Not quite. Try again!', textAlign: TextAlign.center),
            ),
        ],
      ),
    );
  }
}
