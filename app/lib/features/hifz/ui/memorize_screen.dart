import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/jariya/tab_bar.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/needs_profile.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/hifz/domain/sky.dart';
import 'package:jariya/features/hifz/ui/quran_sky.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';
import 'package:jariya/features/wird/domain/wird_controller.dart';

/// The Memorize tab: every surah as a star, lit by how well it is memorized.
class MemorizeScreen extends ConsumerStatefulWidget {
  const MemorizeScreen({super.key});

  @override
  ConsumerState<MemorizeScreen> createState() => _MemorizeScreenState();
}

class _MemorizeScreenState extends ConsumerState<MemorizeScreen> {
  int? _selected;
  int? _juz;

  @override
  Widget build(BuildContext context) {
    if (ref.watch(activeLearnerProvider) == null) {
      return const Scaffold(
        body: SafeArea(child: NeedsProfile(feature: 'the memorization tracker')),
      );
    }
    final chapters = ref.watch(chaptersProvider);
    final juzs = ref.watch(juzsProvider);
    final summary = ref.watch(hifzSummaryProvider);
    final due = ref.watch(hifzDueProvider);
    final error = chapters.error ?? juzs.error ?? summary.error ?? due.error;
    final ready = chapters.hasValue && juzs.hasValue && summary.hasValue && due.hasValue;
    return Scaffold(
      body: SafeArea(
        child: !ready
            ? AsyncView<Object?>(
                value: error != null ? AsyncError(error, StackTrace.empty) : const AsyncLoading(),
                builder: (_) => const SizedBox.shrink(),
                onRetry: () => ref
                  ..invalidate(chaptersProvider)
                  ..invalidate(juzsProvider)
                  ..invalidate(hifzSummaryProvider)
                  ..invalidate(hifzDueProvider),
              )
            : _content(
                context,
                chapters: chapters.requireValue,
                juzs: juzs.requireValue,
                summary: summary.value ?? const HifzSummary(chapters: {}, juzs: {}),
                due: due.value ?? const [],
              ),
      ),
    );
  }

  Widget _content(
    BuildContext context, {
    required List<Chapter> chapters,
    required List<Juz> juzs,
    required HifzSummary summary,
    required List<AyahProgress> due,
  }) {
    final t = Theme.of(context).textTheme;
    final byId = {for (final c in chapters) c.id: c};
    final states = [
      for (var n = 1; n <= 114; n++) starStateFor(summary.chapters[n], byId[n]?.versesCount ?? 0),
    ];
    final memorized = states.where((s) => s == StarState.memorized).length;
    final learning = states.where((s) => s == StarState.learning).length;
    final dueChapters = {for (final a in due) a.chapter};

    // The selected star defaults to the first surah with something due, else the first
    // surah with progress.
    final selected =
        _selected ??
        (due.isNotEmpty
            ? due.first.chapter
            : (states.indexWhere((s) => s != StarState.none) + 1).clamp(0, 114));

    final juzMap = {for (final j in juzs) j.number: j};
    final top = _topJuz(juzs, summary);
    final next = juzs
        .map((j) => j.number)
        .where((n) => top != null && n < top)
        .fold<int?>(null, (best, n) => best == null || n > best ? n : best);
    final highlighted = _juz == null || juzMap[_juz] == null
        ? const <int>{}
        : juzMap[_juz]!.verseMapping.keys.toSet();

    String juzLabel(int n) {
      final surahs = juzMap[n]!.verseMapping.keys;
      final done = surahs.where((c) => states[c - 1] == StarState.memorized).length;
      return 'Juz $n · $done/${surahs.length}';
    }

    return ListView(
      padding: EdgeInsets.fromLTRB(20, 16, 20, shellBottomInset(context)),
      children: [
        Row(
          children: [
            Expanded(child: Text('Your Quran sky', style: t.headlineSmall)),
            const ProfileButton(),
          ],
        ),
        const SizedBox(height: 4),
        Text('Each star is a surah. Memorized surahs glow.', style: t.bodySmall),
        const SizedBox(height: 16),
        Row(
          children: [
            Expanded(
              child: _Stat(value: memorized, label: 'Memorized'),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _Stat(value: learning, label: 'Learning', accent: true),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: _Stat(value: due.length, label: 'Revise today'),
            ),
          ],
        ),
        const SizedBox(height: 8),
        AspectRatio(
          aspectRatio: 1,
          child: QuranSky(
            states: states,
            selected: selected == 0 ? null : selected,
            highlighted: highlighted,
            onSelect: (n) => setState(() => _selected = n),
          ),
        ),
        const SizedBox(height: 8),
        if (selected != 0)
          _SelectedCard(
            number: selected,
            chapter: byId[selected],
            state: states[selected - 1],
            progress: summary.chapters[selected],
            isDue: dueChapters.contains(selected),
          ),
        const SizedBox(height: 16),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (top != null)
              NoorChip(
                label: juzLabel(top),
                selected: _juz == top,
                onTap: () => setState(() => _juz = _juz == top ? null : top),
              ),
            if (next != null)
              NoorChip(
                label: 'Juz $next',
                selected: _juz == next,
                onTap: () => setState(() => _juz = _juz == next ? null : next),
              ),
            NoorChip(label: 'List view', onTap: () => context.go('/memorize/list')),
          ],
        ),
      ],
    );
  }

  /// The juz with the most progress (ties and no progress: the highest juz number).
  int? _topJuz(List<Juz> juzs, HifzSummary summary) {
    int? best;
    var bestScore = -1;
    for (final j in juzs) {
      final c = summary.juzs[j.number];
      final score = c == null ? 0 : c.memorized + c.learning;
      if (score > bestScore || (score == bestScore && j.number > (best ?? 0))) {
        best = j.number;
        bestScore = score;
      }
    }
    return best;
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.value, required this.label, this.accent = false});
  final int value;
  final String label;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return NoorCard(
      radius: NoorRadii.r20,
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$value',
            style: t.titleLarge?.copyWith(
              color: accent ? context.jariya.accent : context.jariya.ink,
            ),
          ),
          const SizedBox(height: 2),
          Text(label, style: t.bodySmall, maxLines: 1, overflow: TextOverflow.ellipsis),
        ],
      ),
    );
  }
}

class _SelectedCard extends ConsumerWidget {
  const _SelectedCard({
    required this.number,
    required this.chapter,
    required this.state,
    required this.progress,
    required this.isDue,
  });

  final int number;
  final Chapter? chapter;
  final StarState state;
  final ProgressCount? progress;
  final bool isDue;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final label = switch (state) {
      StarState.memorized => 'Memorized',
      StarState.learning => 'Learning',
      StarState.none => 'Not started',
    };
    final last = progress?.lastReviewedAt;
    var subtitle = 'Surah $number';
    if (last != null) {
      final now = ref.watch(clockProvider)();
      final days = DateTime(
        now.year,
        now.month,
        now.day,
      ).difference(DateTime(last.toLocal().year, last.toLocal().month, last.toLocal().day)).inDays;
      final ago = switch (days) {
        <= 0 => 'today',
        1 => '1 day ago',
        _ => '$days days ago',
      };
      subtitle += ' · last revised $ago';
    }
    return NoorCard(
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SectionLabel(isDue ? '$label · Revise today' : label, color: context.jariya.soft),
                const SizedBox(height: 4),
                Text(chapter?.nameSimple ?? 'Surah $number', style: t.titleLarge),
                const SizedBox(height: 4),
                Text(subtitle, style: t.bodySmall),
              ],
            ),
          ),
          const SizedBox(width: 12),
          NoorButton(
            label: isDue ? 'Revise' : 'Open',
            expand: false,
            onPressed: () => isDue
                ? context.go('/memorize/list?tab=review')
                : context.go('/memorize/surah/$number'),
          ),
        ],
      ),
    );
  }
}
