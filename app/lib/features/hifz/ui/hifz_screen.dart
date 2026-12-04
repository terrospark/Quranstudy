import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:go_router/go_router.dart';
import 'package:jariya/core/dates.dart';
import 'package:jariya/core/jariya/jariya_theme.dart';
import 'package:jariya/core/noor/tokens.dart';
import 'package:jariya/core/noor/widgets.dart';
import 'package:jariya/core/widgets/async_view.dart';
import 'package:jariya/core/widgets/needs_profile.dart';
import 'package:jariya/core/widgets/quran_text.dart';
import 'package:jariya/features/account/domain/account_state.dart';
import 'package:jariya/features/account/ui/profile_button.dart';
import 'package:jariya/features/daily_portion/domain/daily_portion_controller.dart';
import 'package:jariya/features/hifz/data/hifz_repository.dart';
import 'package:jariya/features/hifz/domain/hifz_models.dart';
import 'package:jariya/features/hifz/domain/hifz_state.dart';
import 'package:jariya/features/reader/data/content_repository.dart';
import 'package:jariya/features/reader/data/reader_providers.dart';
import 'package:jariya/features/reader/domain/models.dart';

class HifzScreen extends ConsumerWidget {
  const HifzScreen({this.initialTab, super.key});

  /// 'review', 'surahs' or 'juz'; defaults to review.
  final String? initialTab;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(activeLearnerProvider) == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Memorization')),
        body: const NeedsProfile(feature: 'the memorization tracker'),
      );
    }
    return DefaultTabController(
      length: 3,
      initialIndex: switch (initialTab) {
        'surahs' => 1,
        'juz' => 2,
        _ => 0,
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Memorization'),
          actions: const [ProfileButton()],
          bottom: TabBar(
            labelColor: context.jariya.ink,
            unselectedLabelColor: context.jariya.muted,
            indicatorColor: context.jariya.accent,
            dividerColor: context.jariya.glassEdge,
            tabs: const [
              Tab(text: 'Review'),
              Tab(text: 'Surahs'),
              Tab(text: 'Juz'),
            ],
          ),
        ),
        body: const TabBarView(children: [_ReviewTab(), _SurahProgressTab(), _JuzProgressTab()]),
      ),
    );
  }
}

class _ReviewTab extends ConsumerWidget {
  const _ReviewTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return AsyncView<List<AyahProgress>?>(
      value: ref.watch(hifzDueProvider),
      onRetry: () => ref.invalidate(hifzDueProvider),
      builder: (due) {
        if (due == null || due.isEmpty) {
          return const Center(
            child: Padding(
              padding: EdgeInsets.all(24),
              child: Text(
                'Nothing to revise today.\nMark ayahs as memorized in the Surahs tab '
                'and they will come back here on a schedule.',
                textAlign: TextAlign.center,
              ),
            ),
          );
        }
        return ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Text(
              '${due.length} ayahs to revise today',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            for (final a in due) _ReviewCard(item: a),
          ],
        );
      },
    );
  }
}

final FutureProviderFamily<Verse, String> _verseProvider = FutureProvider.family<Verse, String>(
  (ref, key) => ref.watch(contentRepositoryProvider).verse(key),
);

class _ReviewCard extends ConsumerWidget {
  const _ReviewCard({required this.item});
  final AyahProgress item;

  Future<void> _review(WidgetRef ref, {required bool good}) async {
    final learner = ref.read(activeLearnerProvider);
    if (learner == null) return;
    await ref
        .read(hifzRepositoryProvider)
        .review(learner.id, item.verseKey, good: good, date: isoDate(ref.read(clockProvider)()));
    ref
      ..invalidate(hifzDueProvider)
      ..invalidate(hifzSummaryProvider); // the sky's "last revised"
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final verse = ref.watch(_verseProvider(item.verseKey));
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: NoorCard(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(item.verseKey, style: Theme.of(context).textTheme.labelMedium),
            // Recite from memory first, then reveal to check.
            ExpansionTile(
              title: const Text('Recite from memory, then tap to check'),
              children: [
                verse.when(
                  data: (v) => QuranText(v.textUthmani, fontSize: 26),
                  loading: () => const LinearProgressIndicator(),
                  error: (_, _) => const Text('Could not load the ayah'),
                ),
              ],
            ),
            Row(
              children: [
                Expanded(
                  child: NoorButton(
                    kind: NoorButtonKind.secondary,
                    onPressed: () => _review(ref, good: false),
                    label: 'I struggled',
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: NoorButton(
                    onPressed: () => _review(ref, good: true),
                    label: 'I remembered',
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _SurahProgressTab extends ConsumerWidget {
  const _SurahProgressTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(hifzSummaryProvider).value;
    return AsyncView<List<Chapter>>(
      value: ref.watch(chaptersProvider),
      builder: (chapters) => ListView.builder(
        itemCount: chapters.length,
        itemBuilder: (_, i) {
          final c = chapters[i];
          final p = summary?.chapters[c.id];
          final memorized = p?.memorized ?? 0;
          return ListTile(
            title: Text('${c.id}. ${c.nameSimple}'),
            subtitle: LinearProgressIndicator(value: memorized / c.versesCount),
            trailing: Text('$memorized/${c.versesCount}'),
            onTap: () => context.push('/memorize/surah/${c.id}'),
          );
        },
      ),
    );
  }
}

class _JuzProgressTab extends ConsumerWidget {
  const _JuzProgressTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final summary = ref.watch(hifzSummaryProvider).value;
    return AsyncView<List<Juz>>(
      value: ref.watch(juzsProvider),
      builder: (juzs) => ListView.builder(
        itemCount: juzs.length,
        itemBuilder: (_, i) {
          final j = juzs[i];
          final memorized = summary?.juzs[j.number]?.memorized ?? 0;
          final total = j.versesCount == 0 ? 1 : j.versesCount;
          return ListTile(
            title: Text('Juz ${j.number}'),
            subtitle: LinearProgressIndicator(value: memorized / total),
            trailing: Text('$memorized/${j.versesCount}'),
          );
        },
      ),
    );
  }
}

/// Grid of ayahs in a surah; tap to cycle New → Learning → Memorized.
class SurahHifzScreen extends ConsumerWidget {
  const SurahHifzScreen({required this.chapterId, super.key});
  final int chapterId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final verses = ref.watch(chapterVersesProvider(chapterId));
    final progress = ref.watch(chapterHifzProvider(chapterId));
    final notifier = ref.read(chapterHifzProvider(chapterId).notifier);
    final chapter = ref.watch(chapterProvider(chapterId)).value;

    Color colorFor(AyahStatus s) => switch (s) {
      AyahStatus.newAyah => context.jariya.glassEdge,
      AyahStatus.learning => context.jariya.accent.withValues(alpha: 0.55),
      AyahStatus.memorized => context.jariya.accent,
    };

    return Scaffold(
      appBar: AppBar(
        title: Text(chapter == null ? 'Surah $chapterId' : chapter.nameSimple),
        actions: [
          PopupMenuButton<AyahStatus>(
            tooltip: 'Mark all',
            onSelected: (s) => notifier.setStatus(verses.value ?? const [], s),
            itemBuilder: (_) => [
              for (final s in AyahStatus.values)
                PopupMenuItem(value: s, child: Text('Mark all as ${s.label.toLowerCase()}')),
            ],
          ),
        ],
      ),
      body: AsyncView<List<Verse>>(
        value: verses,
        builder: (list) => Column(
          children: [
            Padding(
              padding: const EdgeInsets.all(16),
              child: Text(
                'Tap an ayah to change it: New → Learning → Memorized',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ),
            Wrap(
              spacing: 8,
              children: [
                for (final s in AyahStatus.values)
                  Chip(
                    avatar: CircleAvatar(backgroundColor: colorFor(s)),
                    label: Text(s.label),
                  ),
              ],
            ),
            Expanded(
              child: GridView.builder(
                padding: const EdgeInsets.all(12),
                gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
                  maxCrossAxisExtent: 56,
                  mainAxisSpacing: 6,
                  crossAxisSpacing: 6,
                ),
                itemCount: list.length,
                itemBuilder: (_, i) {
                  final v = list[i];
                  final status = progress.value?[v.verseKey]?.status ?? AyahStatus.newAyah;
                  final color = colorFor(status);
                  return Semantics(
                    button: true,
                    label: 'Ayah ${v.verseNumber}: ${status.label}',
                    child: Material(
                      color: color,
                      borderRadius: BorderRadius.circular(NoorRadii.r14),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(NoorRadii.r14),
                        onTap: () => notifier.setStatus([v], status.next),
                        child: Center(
                          child: Text(
                            '${v.verseNumber}',
                            style: TextStyle(
                              fontFamily: NoorFonts.inter,
                              fontWeight: FontWeight.w600,
                              color: status == AyahStatus.memorized
                                  ? context.jariya.bg
                                  : context.jariya.ink,
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
